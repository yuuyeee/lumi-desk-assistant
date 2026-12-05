import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';
const PORT = Number(process.env.PORT || 3000);
const bin = (name) => path.join(root, 'node_modules', '.bin', isWin ? `${name}.cmd` : name);

function isPortOpen(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port, timeout: 1000 });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

const portOpen = await isPortOpen(PORT);

let server = null;
if (portOpen) {
  console.log(`端口 ${PORT} 已有服务在运行，直接复用（网页版和桌面版可同时使用同一个后端）。`);
} else {
  server = spawn(bin('tsx'), ['server.ts'], { cwd: root, stdio: 'inherit', shell: isWin });
}

const electron = spawn(bin('electron'), ['.'], {
  cwd: root,
  stdio: 'inherit',
  shell: isWin,
  env: { ...process.env, LUMIDESK_DESKTOP_DEV: '1' },
});

const shutdown = () => {
  try {
    server?.kill();
  } catch {}
  try {
    electron.kill();
  } catch {}
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
electron.on('exit', shutdown);
server?.on('exit', shutdown);
