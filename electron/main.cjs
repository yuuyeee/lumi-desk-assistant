const { app, BrowserWindow, globalShortcut, session } = require('electron');
const path = require('node:path');

const IS_DEV = process.env.LUMIDESK_DESKTOP_DEV === '1';
const PORT = Number(process.env.PORT || 3000);
const APP_URL = `http://127.0.0.1:${PORT}`;

let mainWindow = null;

function sendSpeakerKey() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('speaker-key');
  }
}

/** 把蓝牙音箱 AVRCP 的播放/暂停/切歌媒体键全局注册为「唤起/挂断通话」。 */
function registerMediaKeys() {
  const keys = ['MediaPlayPause', 'MediaNextTrack', 'MediaPreviousTrack', 'MediaStop'];
  let registered = 0;
  for (const key of keys) {
    try {
      if (globalShortcut.register(key, sendSpeakerKey)) registered += 1;
    } catch {
      // 单个键被占用时跳过。
    }
  }
  if (registered === 0) {
    console.warn('未能注册任何媒体按键，请检查系统媒体键是否被其它应用占用。');
  }
}

/** 生产模式：在主进程内直接启动打包好的服务端（dist/server.mjs）并托管前端。 */
async function ensureProductionServer() {
  if (IS_DEV) return;
  process.env.NODE_ENV = 'production';
  const fs = require('node:fs');
  const { pathToFileURL } = require('node:url');

  // 打包时 .env 会通过 extraResources 放到 resources/.env；
  // dotenv 默认从 process.cwd() 读取，这里把 cwd 指向 resources 目录以便读取 API Key。
  const packagedEnv = path.join(process.resourcesPath, '.env');
  if (fs.existsSync(packagedEnv)) {
    process.chdir(process.resourcesPath);
  }

  const serverFile = path.join(__dirname, '..', 'dist', 'server.mjs');
  try {
    await import(pathToFileURL(serverFile).href);
  } catch (error) {
    console.error('未找到 dist/server.mjs，请先执行：npm run build && npm run build:server', error);
    app.quit();
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#EEF3F8',
    autoHideMenuBar: true,
    title: 'LumiDesk 智能助手',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  mainWindow.loadURL(APP_URL);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  await ensureProductionServer();

  // 桌面应用：自动放行麦克风权限，不再弹浏览器式授权提示。
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === 'media' || permission === 'audioCapture');
  });

  createWindow();
  registerMediaKeys();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});
