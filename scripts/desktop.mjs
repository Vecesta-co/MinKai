import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tauriDir = join(root, 'apps', 'desktop', 'src-tauri');
const resourcesDir = join(tauriDir, 'resources');
const appDir = join(resourcesDir, 'app');
const deployTmp = join(resourcesDir, '.deploy-tmp');
const pnpm = process.env.npm_execpath ?? (process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm');
const workspaceLibs = [
  '@minkai/shared',
  '@minkai/workflows',
  '@minkai/fake-comfyui',
  '@minkai/catalog',
  '@minkai/providers',
];

function run(args, label) {
  const result = spawnSync(pnpm, args, {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, NO_COLOR: '1' },
  });
  if (result.error) throw new Error(`${label} could not start: ${result.error.message}`);
  if (result.status !== 0) {
    throw new Error(`${label} failed with exit code ${String(result.status)}`);
  }
}

function buildApp() {
  const filters = workspaceLibs.flatMap((name) => ['--filter', name]);
  run([...filters, 'build'], 'workspace libraries build');
  run(['--filter', '@minkai/server', 'build'], 'server build');
  run(['--filter', '@minkai/web', 'build'], 'web build');
}

function moveIfPresent(from, to) {
  if (!existsSync(from)) return;
  mkdirSync(dirname(to), { recursive: true });
  renameSync(from, to);
}

function stripPackageExtras(packageDir) {
  for (const name of [
    'src',
    'test',
    'scripts',
    'tsconfig.json',
    'tsconfig.build.json',
    'vitest.config.ts',
    'vitest.live.config.ts',
    '.gitkeep',
  ]) {
    rmSync(join(packageDir, name), { recursive: true, force: true });
  }
}

function stageRuntime() {
  rmSync(appDir, { recursive: true, force: true });
  rmSync(deployTmp, { recursive: true, force: true });
  mkdirSync(resourcesDir, { recursive: true });

  // pnpm deploy resolves the production dependency graph into a hoisted
  // node_modules tree with real files (no symlinks for the Windows installer).
  run(
    ['--filter', '@minkai/server', 'deploy', '--prod', '--node-linker=hoisted', deployTmp],
    'server production deploy',
  );

  const serverDir = join(appDir, 'apps', 'server');
  mkdirSync(serverDir, { recursive: true });
  for (const name of ['dist', 'package.json', 'drizzle', 'prompts']) {
    moveIfPresent(join(deployTmp, name), join(serverDir, name));
  }
  moveIfPresent(join(deployTmp, 'node_modules'), join(appDir, 'node_modules'));

  // Bundle the Node runtime that runs the sidecar; release installers must not
  // depend on a system Node install. Unix layout mirrors the sidecar resolver.
  if (process.platform === 'win32') {
    cpSync(process.execPath, join(appDir, 'node.exe'));
  } else {
    mkdirSync(join(appDir, 'bin'), { recursive: true });
    cpSync(process.execPath, join(appDir, 'bin', 'node'));
  }

  cpSync(join(root, 'apps', 'web', 'dist'), join(appDir, 'apps', 'web', 'dist'), {
    recursive: true,
  });

  // Drop source/tests/tsconfigs from bundled workspace packages; only dist and
  // package.json are read at runtime.
  const minkaiScope = join(appDir, 'node_modules', '@minkai');
  for (const name of workspaceLibs) {
    const packageDir = join(minkaiScope, name.slice('@minkai/'.length));
    stripPackageExtras(packageDir);
  }
  rmSync(deployTmp, { recursive: true, force: true });

  const entry = join(serverDir, 'dist', 'main.js');
  if (!existsSync(entry)) throw new Error(`staged server entry missing: ${entry}`);
  if (!existsSync(join(appDir, 'apps', 'web', 'dist', 'index.html'))) {
    throw new Error('staged web build missing apps/web/dist/index.html');
  }
  console.log('Desktop runtime staged at apps/desktop/src-tauri/resources/app');
}

const mode = process.argv[2];
if (mode === 'prepare') {
  buildApp();
  stageRuntime();
} else if (mode === 'dev') {
  buildApp();
  stageRuntime();
  run(['--filter', '@minkai/desktop', 'exec', 'tauri', 'dev'], 'tauri dev');
} else if (mode === 'build') {
  buildApp();
  stageRuntime();
  // NSIS only on Windows: the MSI/WiX download is a separate toolchain that is
  // not needed for the single Windows installer target. Other OSes use their
  // default native bundle targets.
  const bundleArgs = process.platform === 'win32' ? ['--bundles', 'nsis'] : [];
  run(['--filter', '@minkai/desktop', 'exec', 'tauri', 'build', ...bundleArgs], 'tauri build');
} else {
  console.error('Usage: node scripts/desktop.mjs <prepare|dev|build>');
  process.exitCode = 1;
}
