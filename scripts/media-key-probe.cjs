// 媒体键探测工具：注册 AVRCP 四个媒体键，按键时打印收到的具体命令。
// 用途：确认音箱按键（单击/双击/长按）实际被 Windows 路由成了哪个媒体命令。
const { app, globalShortcut } = require('electron');

const KEYS = [
  'MediaPlayPause',
  'MediaNextTrack',
  'MediaPreviousTrack',
  'MediaStop',
];

app.whenReady().then(() => {
  let ok = 0;
  for (const key of KEYS) {
    try {
      const registered = globalShortcut.register(key, () => {
        const t = new Date().toLocaleTimeString('zh-CN', { hour12: false });
        console.log(`>>> 收到媒体键: ${key}  @ ${t}`);
      });
      if (registered) {
        ok += 1;
        console.log(`[注册成功] ${key}`);
      } else {
        console.warn(`[注册失败] ${key} —— 可能被其它应用占用`);
      }
    } catch (e) {
      console.warn(`[异常] ${key}: ${e && e.message ? e.message : e}`);
    }
  }
  console.log(`\n已注册 ${ok}/${KEYS.length} 个媒体键。`);
  console.log('现在请按音箱按键（单击 / 双击 / 长按），收到的命令会打印在下面。');
  console.log('测试完成后告诉我，我会读取并分析。\n');
});

app.on('will-quit', () => globalShortcut.unregisterAll());
