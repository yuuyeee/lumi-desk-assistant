<div align="center">
<img width="1200" height="475" alt="LumiDesk Banner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# LumiDesk 智能桌面助手

面向电脑桌面的智能 AI 情感交互助手：问答、定时提醒、虚拟形象表情动作、蓝牙音箱按键唤醒，以及完整的语音对话。

## 技术栈

- **大模型对话**：DeepSeek `deepseek-flash`（`POST /chat/completions`，JSON 输出，关闭思考模式以降低语音场景延迟）
- **语音识别 ASR**：固定使用 DeepSeek 云端 `POST /v1/tools/asr`（浏览器录音 → 16 kHz 单声道 WAV → 服务端转发）
- **语音合成 TTS**：固定使用 DeepSeek 云端 `POST /v1/tools/tts`（音色 `stella` / `tide`，WAV 返回后由浏览器播放）
- 前端：React 19 + Vite + Tailwind CSS；服务端：Express（同时负责转发 DeepSeek 请求，API Key 不暴露给浏览器）

## 本地运行

**Prerequisites:** Node.js 20+

1. 安装依赖：
   `npm install`（或 `pnpm install`）
2. 复制环境变量模板并填入 DeepSeek API Key：

   ```bash
   cp .env.example .env
   ```

   ```env
   DEEPSEEK_API_KEY="sk-..."
   ```

3. 启动：
   `npm run dev`
4. 浏览器打开 `http://localhost:3000`。

> 未配置 `DEEPSEEK_API_KEY` 时页面仍可打开，但对话、语音识别与语音合成会返回明确的中文配置提示。

## 语音交互说明

- 点击麦克风开始录音，再次点击结束；录音会在浏览器内转码为 16 kHz 单声道 16 位 PCM WAV，再上传服务端调用 DeepSeek ASR（单次最长 60 秒，DeepSeek 上限 120 秒 / 8 MiB）。
- 语音合成固定走云端，不支持浏览器本地合成回退；可在「蓝牙与语音」设置中切换 `stella`（女声）/ `tide`（男声）并试听。
- **音频输出**：语音播报默认跟随 Windows 默认播放设备；在「蓝牙与语音 → 语音播报的音频输出设备」里可以显式选择蓝牙音箱。Chrome / Edge 通过 `setSinkId` 把语音和提示音切到所选设备。
- **蓝牙音箱要求**：必须先在 Windows「设置 → 蓝牙和其他设备」中配对并连接，浏览器才能看到该输出设备。Web Bluetooth（应用里的 BLE 配对）只能读取电量/媒体按键，**不能传输音频**，不要把两者混为一谈。
- **音箱物理键唤醒**：桌面版（Electron）用 `globalShortcut` 全局接收音箱的「播放/暂停/切歌」按键，**空闲时不占用麦克风/音频输出**。按下按键进入**通话模式**（麦克风持续占用，自动「听 → 回复 → 再听」循环），再次按键或在界面点击「通话中 · 挂断」结束并释放。注意浏览器只能收到离散按键事件，**无法区分长按/短按**；浏览器版不常驻媒体会话，因此空闲时收不到物理键，请用界面按钮或桌面版。
- API 端点：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 查看当前模型、Key 是否配置、语音接口信息 |
| POST | `/api/assistant` | 对话（DeepSeek Chat Completions） |
| POST | `/api/asr` | 语音识别（DeepSeek `/v1/tools/asr`） |
| POST | `/api/tts` | 语音合成（DeepSeek `/v1/tools/tts`） |

## 桌面应用（Electron）

浏览器对麦克风授权、媒体键路由有较多限制；项目内置了一个 Electron 外壳，把同一个前端跑成桌面应用：

- 自动放行麦克风权限（不再弹授权框）
- 用 `globalShortcut` 全局注册音箱的媒体键（`MediaPlayPause / MediaNextTrack / MediaPreviousTrack / MediaStop`），即使窗口不在前台也能唤起/挂断通话
- 复用现有 Express 服务（DeepSeek 对话 / ASR / TTS 代理）

```bash
# 开发模式：一条命令同时启动服务端 + Electron 窗口
npm install
npm run desktop

# 生产模式（打包成可分发版本，需先构建）
npm run build
npm run build:server
npm run desktop:prod
```

> 说明：`npm install` 会下载 Electron 运行时（约百余 MB）。桌面版仍无法区分蓝牙音箱的「长按/短按」（AVRCP 只提供离散媒体键事件），但解决了权限弹窗、前台聚焦、媒体键被抢占等问题。打包成 `.exe` 安装包可再接入 `electron-builder`。

## 相关文档

- DeepSeek API 文档：https://api-docs.deepseek.com/zh-cn/
- 语音识别：https://api-docs.deepseek.com/zh-cn/guides/asr/
- 语音合成：https://api-docs.deepseek.com/zh-cn/guides/tts/
