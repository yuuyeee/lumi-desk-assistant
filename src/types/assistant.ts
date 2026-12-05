export type LayoutStyleId = 'zen' | 'hardware' | 'spatial' | 'nocturne' | 'clay';

export type AvatarEmotion =
  | 'idle'
  | 'daydream'
  | 'bored'
  | 'listening'
  | 'thinking'
  | 'busy'
  | 'alert'
  | 'happy'
  | 'affectionate'
  | 'shy'
  | 'sad'
  | 'angry'
  | 'surprised'
  | 'worried'
  | 'sleepy'
  | 'proud'
  | 'curious';

export type SpeakerConnectionStatus = 'disconnected' | 'connected' | 'triggered';

export type DeepSeekVoiceId = 'stella' | 'tide';

/** 语音输入状态：静默 / 启动录音 / 录音中 / 云端识别中。 */
export type MicPhase = 'idle' | 'starting' | 'recording' | 'transcribing';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  viaVoice?: boolean;
  emotion?: AvatarEmotion;
}

export interface ReminderItem {
  id: string;
  title: string;
  time: string;
  category: string;
  completed: boolean;
  urgent?: boolean;
}

export interface SpeakerState {
  deviceName: string;
  batteryPercent: number | null;
  status: SpeakerConnectionStatus;
  volume: number;
  lastTriggerAt: string | null;
  isRealBluetooth?: boolean;
}

/** 浏览器可见的音频输出设备（来自 navigator.mediaDevices.enumerateDevices）。 */
export interface AudioOutputDevice {
  deviceId: string;
  label: string;
}
