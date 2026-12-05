import { Bluetooth, Check, Cloud, Mic, RefreshCw, Speaker, Volume2, X } from 'lucide-react';
import type { AudioOutputDevice, DeepSeekVoiceId, SpeakerState } from '../types/assistant';
import { DEEPSEEK_VOICE_OPTIONS } from '../utils/assistantLogic';
import { isWebBluetoothSupported } from '../utils/audio';

interface HardwareSettingsModalProps {
  open: boolean;
  onClose: () => void;
  speaker: SpeakerState;
  onPairRealBluetooth: () => void;
  isPairingBluetooth: boolean;
  bluetoothNotice: string | null;
  voiceId: DeepSeekVoiceId;
  onChangeVoiceId: (voice: DeepSeekVoiceId) => void;
  audioOutputs: AudioOutputDevice[];
  audioSinkId: string;
  audioOutputLabel: string;
  audioOutputNotice: string | null;
  sinkSupported: boolean;
  onSelectAudioSink: (deviceId: string) => void;
  audioInputs: AudioOutputDevice[];
  micId: string;
  onSelectMic: (deviceId: string) => void;
  onRefreshAudioOutputs: () => void;
  audioOutputsRefreshing: boolean;
  onTestVoice: () => void;
  onClearHistory: () => void;
}

export function HardwareSettingsModal({
  open,
  onClose,
  speaker,
  onPairRealBluetooth,
  isPairingBluetooth,
  bluetoothNotice,
  voiceId,
  onChangeVoiceId,
  audioOutputs,
  audioSinkId,
  audioOutputLabel,
  audioOutputNotice,
  sinkSupported,
  onSelectAudioSink,
  audioInputs,
  micId,
  onSelectMic,
  onRefreshAudioOutputs,
  audioOutputsRefreshing,
  onTestVoice,
  onClearHistory,
}: HardwareSettingsModalProps) {
  if (!open) return null;

  const btSupported = isWebBluetoothSupported();

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/40 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="w-full max-w-xl bg-white/95 backdrop-blur-xl text-[#0F172A] rounded-3xl border border-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
          <div>
            <h2 id="settings-modal-title" className="font-geometric text-lg font-semibold">
              蓝牙音箱与云端语音设置
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              对话、语音识别与语音合成都固定使用 DeepSeek 云端 API，支持配对蓝牙设备与选择音色
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置窗口"
            className="p-2 rounded-xl text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto">
          {/* Audio Output Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#0F172A]">语音播报的音频输出设备</h3>
              <button
                type="button"
                onClick={onRefreshAudioOutputs}
                disabled={audioOutputsRefreshing}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap disabled:opacity-50 disabled:hover:no-underline"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${audioOutputsRefreshing ? 'animate-spin' : ''}`} />
                <span>{audioOutputsRefreshing ? '正在刷新…' : '刷新设备列表'}</span>
              </button>
            </div>

            <p className="text-xs text-[#475569] leading-relaxed">
              这里选择的是 DeepSeek 语音实际播放的设备。蓝牙音箱必须先在
              Windows「设置 → 蓝牙和其他设备」中配对并连接，浏览器才能看到它；选择后语音与提示音会通过系统接口
              <span className="font-mono-tabular"> setSinkId </span>
              切到该设备，而不是笔记本扬声器。
            </p>

            <div className="flex items-start gap-2">
              <Speaker className="w-4 h-4 text-[#2563EB] mt-2 shrink-0" />
              <select
                value={audioSinkId}
                onChange={(event) => onSelectAudioSink(event.target.value)}
                disabled={!sinkSupported}
                aria-label="选择音频输出设备"
                className="flex-1 min-w-0 px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-xl focus:outline-none focus:border-[#2563EB] disabled:bg-[#F1F5F9] disabled:text-[#94A3B8]"
              >
                <option value="">系统默认输出（跟随 Windows 默认设备）</option>
                {audioOutputs.map((device) => (
                  <option key={device.deviceId} value={device.deviceId}>
                    {device.label}
                  </option>
                ))}
              </select>
            </div>

            <p className="text-[11px] text-[#64748B]">
              当前播放通道：<span className="text-[#0F172A] font-medium">{audioOutputLabel}</span>
            </p>

            {!sinkSupported && (
              <p className="text-xs text-[#92400E] bg-[#FEF3C7] border border-[#FDE68A] px-3 py-2 rounded-xl">
                当前浏览器不支持指定输出设备（需要桌面版 Chrome / Edge）。请把蓝牙音箱设为 Windows 默认播放设备，浏览器会跟随系统输出。
              </p>
            )}

            {audioOutputNotice && (
              <p className="text-xs text-[#1E40AF] bg-[#EFF6FF] border border-[#BFDBFE] px-3 py-2 rounded-xl">
                {audioOutputNotice}
              </p>
            )}
          </section>

          {/* Microphone Input Section */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-[#0F172A]">语音识别的麦克风</h3>
            <p className="text-xs text-[#475569] leading-relaxed">
              对着蓝牙音箱说话没反应，通常是麦克风还停在电脑内置麦克风。请在这里选择音箱的麦克风（例如
              「小米手环多功能桌搭6389」，或带「Hands-Free」的那一项）。
            </p>
            <div className="flex items-start gap-2">
              <Mic className="w-4 h-4 text-[#2563EB] mt-2 shrink-0" />
              <select
                value={micId}
                onChange={(event) => onSelectMic(event.target.value)}
                aria-label="选择麦克风输入设备"
                className="flex-1 min-w-0 px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-xl focus:outline-none focus:border-[#2563EB]"
              >
                <option value="">系统默认麦克风</option>
                {audioInputs.map((device) => (
                  <option key={device.deviceId} value={device.deviceId}>
                    {device.label}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-[11px] text-[#64748B]">
              没看到设备时，先点上面的「刷新设备列表」并允许麦克风权限。
            </p>
          </section>

          <hr className="border-[#E2E8F0]" />

          {/* Bluetooth Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A]">蓝牙 BLE 配对（仅电量/按键）</h3>
              <span className="text-xs font-mono-tabular text-[#2563EB]">
                {speaker.isRealBluetooth ? speaker.deviceName : '未配对'}
              </span>
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              Web Bluetooth 只能连接 BLE 的 GATT 服务（例如读取电量），<span className="font-medium">不能传输音频、也不能把播放切到音箱</span>。音频输出请用上面的设备选择。
              配对的 BLE 设备可用于「播放/暂停/切歌」按键唤醒助手（取决于设备是否暴露媒体按键）。
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onPairRealBluetooth}
                disabled={isPairingBluetooth}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#2563EB] text-white rounded-xl hover:bg-[#1D4ED8] disabled:opacity-50 whitespace-nowrap"
              >
                <Bluetooth className="w-4 h-4" />
                <span>{isPairingBluetooth ? '正在搜索设备...' : '搜索并配对真实蓝牙设备'}</span>
              </button>
              {!btSupported && (
                <span className="text-xs text-[#64748B]">
                  当前浏览器未开启 Web Bluetooth，可使用模拟唤醒键
                </span>
              )}
            </div>

            {bluetoothNotice && (
              <p className="text-xs text-[#1E40AF] bg-[#EFF6FF] border border-[#BFDBFE] px-3 py-2 rounded-xl">
                {bluetoothNotice}
              </p>
            )}
          </section>

          <hr className="border-[#E2E8F0]" />

          {/* Cloud Speech Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A]">DeepSeek 云端语音输出</h3>
              <button
                type="button"
                onClick={onTestVoice}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>试听当前音色</span>
              </button>
            </div>

            <div className="flex items-start gap-3 p-3.5 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF]">
              <Cloud className="w-4 h-4 text-[#2563EB] mt-0.5 shrink-0" />
              <div className="text-xs text-[#1E3A8A] leading-relaxed">
                <p className="font-medium">固定使用 DeepSeek 云端语音（不可切换本地引擎）</p>
                <p className="mt-1 text-[#1E40AF]/90">
                  回复朗读调用 <span className="font-mono-tabular">/v1/tools/tts</span>，语音输入调用{' '}
                  <span className="font-mono-tabular">/v1/tools/asr</span>，需在项目根目录{' '}
                  <span className="font-mono-tabular">.env</span> 配置{' '}
                  <span className="font-mono-tabular">DEEPSEEK_API_KEY</span>。
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs text-[#64748B] mb-2">选择云端音色</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {DEEPSEEK_VOICE_OPTIONS.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onChangeVoiceId(v.id)}
                    className={`p-3.5 rounded-2xl border text-left transition-colors ${
                      voiceId === v.id
                        ? 'border-[#2563EB] bg-[#EFF6FF]'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#94A3B8]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{v.label}</span>
                      {voiceId === v.id && <Check className="w-4 h-4 text-[#2563EB]" />}
                    </div>
                    <p className="text-xs text-[#64748B] mt-1">{v.tone}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-start gap-2 text-xs text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3 py-2">
              <Mic className="w-3.5 h-3.5 text-[#2563EB] mt-0.5 shrink-0" />
              <span>
                语音输入：点击麦克风开始录音，再次点击结束；浏览器内转成 16 kHz 单声道 WAV 后上传 DeepSeek 识别，单次最长 60 秒。
              </span>
            </div>
          </section>
        </div>

        <div className="px-6 py-4 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between">
          <button
            type="button"
            onClick={onClearHistory}
            className="text-xs text-[#64748B] hover:text-[#DC2626] transition-colors"
          >
            重置对话记录
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium bg-[#0F172A] text-white rounded-xl hover:bg-[#1E293B]"
          >
            完成
          </button>
        </div>
      </div>
    </div>
  );
}
