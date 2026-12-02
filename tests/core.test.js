import test from 'node:test';
import path from 'node:path';
import assert from 'node:assert/strict';
import { normalizeRemotePath, assertSafeRemotePath, assertSafeDeploymentTarget, assertRemoteWithin, assertRemoteSibling, remoteJoin } from '../src/main/services/path-utils.js';
import { evaluateUploadPath, evaluateBackupPath } from '../src/main/services/rules.js';
import { selectExpiredBackups } from '../src/main/services/retention.js';
import { createDeploymentPlan } from '../src/main/services/planner.js';
import { resolveZipEntry } from '../src/main/services/zip-extract.js';

test('normalizes Windows and relative paths to POSIX remote paths', () => {
  assert.equal(normalizeRemotePath('var\\www\\site/'), '/var/www/site');
  assert.equal(normalizeRemotePath('/var/www/site'), '/var/www/site');
  assert.equal(remoteJoin('/var/www/site', 'assets/app.js'), '/var/www/site/assets/app.js');
});

test('rejects empty, root, home-root and traversal deployment paths', () => {
  for (const value of ['', '/', '~', '~/www', '/home/alice', '/Users/alice', '/root', '/var/../etc']) {
    assert.throws(() => assertSafeRemotePath(value));
  }
});


test('FTP account root is allowed only with explicit opt-in and safe strategy', () => {
  assert.throws(() => assertSafeRemotePath('/'));
  assert.equal(assertSafeRemotePath('/', { allowAccountRoot: true }), '/');
  assert.equal(assertSafeDeploymentTarget('/', { allowAccountRoot: true, strategy: 'direct' }), '/');
  assert.equal(assertSafeDeploymentTarget('/', { allowAccountRoot: true, strategy: 'diff' }), '/');
  assert.throws(() => assertSafeDeploymentTarget('/', { allowAccountRoot: true, strategy: 'staging' }), /cannot use Staging swap/i);
  assert.throws(() => assertSafeDeploymentTarget('/', { strategy: 'direct' }));
});

test('FTP account-root scope permits child files but never the root itself', () => {
  assert.equal(assertRemoteWithin('/', '/index.php', { allowAccountRoot: true }), '/index.php');
  assert.equal(remoteJoin('/', 'assets/app.css', { allowAccountRoot: true }), '/assets/app.css');
  assert.throws(() => assertRemoteWithin('/', '/', { allowAccountRoot: true }), /root itself/i);
});

test('remote scope prevents prefix confusion and escape', () => {
  assert.equal(assertRemoteWithin('/srv/app', '/srv/app/config/settings.json'), '/srv/app/config/settings.json');
  assert.throws(() => assertRemoteWithin('/srv/app', '/srv/application/config'));
  assert.throws(() => remoteJoin('/srv/app', '../etc/passwd'));
});

test('staging siblings may sit beside a configured child of the account home', () => {
  assert.equal(assertRemoteSibling('/home/alice', '/home/alice/site.__deploy_tmp__'), '/home/alice/site.__deploy_tmp__');
  assert.throws(() => assertRemoteSibling('/home/alice', '/home/alice/other/tmp/file'));
});

test('rule precedence is protect, upload exclude, whitelist, then include', () => {
  const rules = { protect: 'uploads/', uploadExclude: '**', whitelist: '**', whitelistMode: true };
  assert.equal(evaluateUploadPath('uploads/user.jpg', rules).action, 'protected');
  assert.equal(evaluateUploadPath('src/app.js', rules).action, 'skip');
  assert.equal(evaluateUploadPath('src/app.js', { uploadExclude: 'dist/', whitelist: 'src/**', whitelistMode: true }).action, 'include');
  assert.equal(evaluateUploadPath('dist/app.js', { uploadExclude: 'dist/', whitelist: 'dist/**', whitelistMode: true }).reason, 'Upload exclude');
  assert.equal(evaluateUploadPath('readme.md', {}).action, 'include');
});

test('backup exclusions are independent from upload rules', () => {
  assert.equal(evaluateBackupPath('cache/file.bin', { backupExclude: 'cache/' }).action, 'skip');
  assert.equal(evaluateBackupPath('public/index.html', { uploadExclude: 'public/' }).action, 'include');
});

test('retention keeps the most recent N backups', () => {
  const rows = [1, 2, 3, 4].map((day) => ({ id: day, createdAt: '2026-01-0' + day + 'T00:00:00.000Z' }));
  assert.deepEqual(selectExpiredBackups(rows, 2).map((row) => row.id), [2, 1]);
  assert.deepEqual(selectExpiredBackups(rows, 10), []);
});

test('deployment planner calculates changes and honors protected server files', () => {
  const local = [
    { path: 'index.html', size: 20, mtimeMs: 2000 },
    { path: 'uploads/local.txt', size: 8, mtimeMs: 2000 },
    { path: 'assets/new.css', size: 12, mtimeMs: 2000 }
  ];
  const remote = [
    { path: 'index.html', size: 10, modifiedAt: new Date(1000) },
    { path: 'uploads/remote.txt', size: 50, modifiedAt: new Date(1000) },
    { path: 'old.txt', size: 1, modifiedAt: new Date(1000) }
  ];
  const plan = createDeploymentPlan(local, remote, { protect: 'uploads/' }, { strategy: 'diff', deleteRemoved: true });
  assert.deepEqual(plan.uploads.map((row) => row.path), ['index.html', 'assets/new.css']);
  assert.deepEqual(plan.deletions.map((row) => row.path), ['old.txt']);
  assert.ok(plan.skipped.some((row) => row.path === 'uploads/local.txt' && row.reason === 'Protected on server'));
  assert.ok(plan.skipped.some((row) => row.path === 'uploads/remote.txt' && row.reason === 'Protected on server'));
});

test('diff planner skips a same-size file with matching modification time', () => {
  const plan = createDeploymentPlan(
    [{ path: 'app.js', size: 42, mtimeMs: 100000 }],
    [{ path: 'app.js', size: 42, modifiedAt: new Date(100000) }],
    {},
    { strategy: 'diff' }
  );
  assert.equal(plan.uploads.length, 0);
  assert.equal(plan.skipped[0].reason, 'Unchanged (size and modification time)');
});


test('safe ZIP extraction resolves valid relative paths inside its destination', () => {
  const root = path.resolve('deploypilot-extract-root');
  const file = resolveZipEntry(root, { fileName: 'assets/app.js', externalFileAttributes: (0o100644 << 16) >>> 0 });
  const directory = resolveZipEntry(root, { fileName: 'assets/', externalFileAttributes: (0o040755 << 16) >>> 0 });
  assert.equal(file.destination, path.join(root, 'assets', 'app.js'));
  assert.equal(file.isDirectory, false);
  assert.equal(directory.destination, path.join(root, 'assets'));
  assert.equal(directory.isDirectory, true);
});

test('safe ZIP extraction rejects traversal, absolute paths, unsafe Windows names and symlinks', () => {
  const root = path.resolve('deploypilot-extract-root');
  for (const fileName of ['../outside.txt', '/etc/passwd', 'C:/Windows/system.ini', 'folder/../../outside.txt', 'folder/CON.txt', 'folder/stream:name']) {
    assert.throws(() => resolveZipEntry(root, { fileName, externalFileAttributes: (0o100644 << 16) >>> 0 }));
  }
  assert.throws(() => resolveZipEntry(root, {
    fileName: 'payload-link',
    externalFileAttributes: (0o120777 << 16) >>> 0
  }), /symbolic links/i);
});


test('safe ZIP extraction accepts PArchive folders and ordinary Windows-safe file names', () => {
  const root = path.resolve('deploypilot-extract-root');
  const valid = [
    'BackupPArchiveData/1405-07-26_2/users.json',
    'json_PArchive_Data/performance_monthly_infra.json',
    'README.md',
    'file123.php',
    'index.php',
    'assets/v1.1.1.js',
    'My Project/file name.txt',
    'آرشیو/اطلاعات.json'
  ];
  for (const fileName of valid) {
    assert.doesNotThrow(
      () => resolveZipEntry(root, { fileName, externalFileAttributes: (0o100644 << 16) >>> 0 }),
      fileName
    );
  }
});

test('safe ZIP extraction rejects invalid Windows characters, reserved device names, and backslashes', () => {
  const root = path.resolve('deploypilot-extract-root');
  const invalid = [
    'CON', 'CON.txt', 'con.txt', 'NUL.tar.gz', 'COM1.log', 'LPT9.txt',
    'folder/bad:name.txt', 'folder/bad?.txt', 'folder/bad*.txt',
    'folder/bad<name>.txt', 'folder/bad|name.txt',
    'folder/trailingdot.', 'folder/trailingspace ',
    'folder/bad' + String.fromCharCode(1) + '.txt',
    'folder/del' + String.fromCharCode(127) + '.txt',
    'folder/back' + String.fromCharCode(92) + 'slash.txt'
  ];
  for (const fileName of invalid) {
    assert.throws(
      () => resolveZipEntry(root, { fileName, externalFileAttributes: (0o100644 << 16) >>> 0 }),
      undefined,
      fileName
    );
  }
});

test('PArchive backup, upload-exclude, and server-protect rules preserve live data', () => {
  const rules = {
    uploadExclude: '/BackupPArchiveData/\n/json_PArchive_Data/\n/remote_videos/\n/trash_files/\n/uploads/',
    backupExclude: '/.well-known/\n/hamkarico_server/\n/remote_videos/\n/test/\n/trash_files/\n/uploads/',
    protect: '/BackupPArchiveData/\n/json_PArchive_Data/\n/remote_videos/\n/trash_files/\n/uploads/'
  };
  assert.equal(evaluateUploadPath('BackupPArchiveData/snapshot.zip', rules).action, 'protected');
  assert.equal(evaluateUploadPath('json_PArchive_Data/users.json', rules).action, 'protected');
  assert.equal(evaluateBackupPath('json_PArchive_Data/users.json', rules).action, 'include');
  assert.equal(evaluateBackupPath('BackupPArchiveData/snapshot.zip', rules).action, 'include');
  assert.equal(evaluateBackupPath('uploads/photo.jpg', rules).action, 'skip');
  assert.equal(evaluateBackupPath('.well-known/acme-challenge/token', rules).action, 'skip');

  const local = [{ path: 'index.php', size: 15, mtimeMs: 2000 }];
  const remote = [
    { path: 'index.php', size: 10, modifiedAt: new Date(1000) },
    { path: 'json_PArchive_Data/users.json', size: 100, modifiedAt: new Date(1000) },
    { path: 'BackupPArchiveData/snapshot.zip', size: 200, modifiedAt: new Date(1000) },
    { path: 'uploads/photo.jpg', size: 50, modifiedAt: new Date(1000) },
    { path: 'old.php', size: 5, modifiedAt: new Date(1000) }
  ];
  const plan = createDeploymentPlan(local, remote, rules, { strategy: 'diff', deleteRemoved: true });
  assert.deepEqual(plan.deletions.map((file) => file.path), ['old.php']);
  assert.ok(plan.skipped.some((file) => file.path === 'json_PArchive_Data/users.json'));
  assert.ok(plan.skipped.some((file) => file.path === 'BackupPArchiveData/snapshot.zip'));
  assert.ok(plan.skipped.some((file) => file.path === 'uploads/photo.jpg'));
});
