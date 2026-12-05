import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AudioOutputDevice,
  AvatarEmotion,
  ChatMessage,
  DeepSeekVoiceId,
  MicPhase,
  ReminderItem,
  SpeakerState,
} from './types/assistant';
import {
  createReminderItem,
  findDueReminders,
  formatClockTime,
  INITIAL_MESSAGES,
  INITIAL_REMINDERS,
  INITIAL_SPEAKER_STATE,
  isIdleEmotion,
  isValidEmotion,
  looksLikeLookupRequest,
  nextIdleEmotion,
  pickAffectionateReply,
  toggleSpeakerConnection,
} from './utils/assistantLogic';
import {
  listAudioInputDevices,
  listAudioOutputDevices,
  pairRealBluetoothDevice,
  playSpeakerWakeChime,
  registerSpeakerMediaButtonListener,
  requestAudioDeviceLabels,
  setLiveVolume,
  setPreferredAudioSink,
  speakWithDeepSeekTts,
  startConversationLoop,
  startVoiceCapture,
  stopSpeaking,
  supportsAudioOutputSelection,
  type ConversationLoopHandle,
  type VoiceCaptureHandle,
} from './utils/audio';
import { SpatialBentoAssistant } from './components/SpatialBentoAssistant';
import { HardwareSettingsModal } from './components/HardwareSettingsModal';

const STORAGE_REMINDERS_KEY = 'lumidesk_reminders_v1';
const STORAGE_MESSAGES_KEY = 'lumidesk_messages_v1';
const STORAGE_AUDIO_SINK_KEY = 'lumidesk_audio_sink_v1';
const STORAGE_AUDIO_SINK_TOUCHED_KEY = 'lumidesk_audio_sink_touched_v1';
const STORAGE_MIC_KEY = 'lumidesk_mic_v1';
const STORAGE_VOLUME_KEY = 'lumidesk_volume_v1';

function loadStoredVolume(): number {
  if (typeof window === 'undefined') return 68;
  try {
    const raw = window.localStorage.getItem(STORAGE_VOLUME_KEY);
    const parsed = raw === null ? NaN : Number(raw);
    if (Number.isFinite(parsed)) return Math.max(10, Math.min(100, Math.round(parsed)));
  } catch {
    // ignore
  }
  return 68;
}

function loadStoredSinkId(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(STORAGE_AUDIO_SINK_KEY) ?? '';
  } catch {
    return '';
  }
}

function loadStoredMicId(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(STORAGE_MIC_KEY) ?? '';
  } catch {
    return '';
  }
}

function loadStoredSinkTouched(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(STORAGE_AUDIO_SINK_TOUCHED_KEY) === '1';
  } catch {
    return false;
  }
}

const BLUETOOTH_SPEAKER_PATTERN = /蓝牙|bluetooth|桌搭|手环|音箱|speaker|soundbar|耳机|headset|buds/i;
const HANDS_FREE_PATTERN = /hands[- ]?free|communications|通信|免提/i;

/** 从输出设备里挑一个最像蓝牙音箱的，优先排除「免提/通信」端点。 */
function findLikelyBluetoothSpeaker(devices: AudioOutputDevice[]): AudioOutputDevice | null {
  const matches = devices.filter((device) => BLUETOOTH_SPEAKER_PATTERN.test(device.label));
  if (matches.length === 0) return null;
  return matches.find((device) => !HANDS_FREE_PATTERN.test(device.label)) ?? matches[0];
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(null), ms);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      () => {
        window.clearTimeout(timer);
        resolve(null);
      }
    );
  });
}

function loadStoredReminders(): ReminderItem[] {
  if (typeof window === 'undefined') return INITIAL_REMINDERS;
  try {
    const raw = window.localStorage.getItem(STORAGE_REMINDERS_KEY);
    if (!raw) return INITIAL_REMINDERS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_REMINDERS;
  } catch {
    return INITIAL_REMINDERS;
  }
}

function loadStoredMessages(): ChatMessage[] {
  if (typeof window === 'undefined') return INITIAL_MESSAGES;
  try {
    const raw = window.localStorage.getItem(STORAGE_MESSAGES_KEY);
    if (!raw) return INITIAL_MESSAGES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_MESSAGES;
  } catch {
    return INITIAL_MESSAGES;
  }
}

export default function App() {
  const [emotion, setEmotion] = useState<AvatarEmotion>('idle');
  const [speaker, setSpeaker] = useState<SpeakerState>(() => ({
    ...INITIAL_SPEAKER_STATE,
    volume: loadStoredVolume(),
  }));
  const [messages, setMessages] = useState<ChatMessage[]>(loadStoredMessages);
  const [reminders, setReminders] = useState<ReminderItem[]>(loadStoredReminders);
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [voiceId, setVoiceId] = useState<DeepSeekVoiceId>('stella');
  const [micPhase, setMicPhase] = useState<MicPhase>('idle');
  const [callActive, setCallActive] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isPairingBluetooth, setIsPairingBluetooth] = useState(false);
  const [bluetoothNotice, setBluetoothNotice] = useState<string | null>(null);
  const [activeReminderBanner, setActiveReminderBanner] = useState<ReminderItem | null>(null);
  const [audioSinkId, setAudioSinkId] = useState<string>(loadStoredSinkId);
  const [audioOutputs, setAudioOutputs] = useState<AudioOutputDevice[]>([]);
  const [micId, setMicId] = useState<string>(loadStoredMicId);
  const [audioInputs, setAudioInputs] = useState<AudioOutputDevice[]>([]);
  const [audioOutputNotice, setAudioOutputNotice] = useState<string | null>(null);
  const [audioOutputsRefreshing, setAudioOutputsRefreshing] = useState(false);

  const audioOutputLabel = audioSinkId
    ? (audioOutputs.find((device) => device.deviceId === audioSinkId)?.label ?? '已选音频输出设备')
    : '系统默认输出';

  const isDesktopRuntime =
    typeof window !== 'undefined' && window.lumiDesktop?.isDesktop === true;

  const captureRef = useRef<VoiceCaptureHandle | null>(null);
  const micPendingStopRef = useRef(false);
  const firedReminderIdsRef = useRef<Set<string>>(new Set());
  const patCountRef = useRef(0);
  const idleCycleIndexRef = useRef(0);
  const callActiveRef = useRef(false);
  const loopRef = useRef<ConversationLoopHandle | null>(null);
  const speakerVolumeRef = useRef(speaker.volume);

  useEffect(() => {
    speakerVolumeRef.current = speaker.volume;
    setLiveVolume(speaker.volume);
    try {
      window.localStorage.setItem(STORAGE_VOLUME_KEY, String(speaker.volume));
    } catch {
      // ignore quota error
    }
  }, [speaker.volume]);
  const audioSinkIdRef = useRef(audioSinkId);
  const [audioSinkTouched, setAudioSinkTouched] = useState(loadStoredSinkTouched);
  const audioSinkTouchedRef = useRef(audioSinkTouched);
  const audioOutputsRefreshingRef = useRef(false);

  useEffect(() => {
    audioSinkIdRef.current = audioSinkId;
  }, [audioSinkId]);

  useEffect(() => {
    audioSinkTouchedRef.current = audioSinkTouched;
    try {
      window.localStorage.setItem(STORAGE_AUDIO_SINK_TOUCHED_KEY, audioSinkTouched ? '1' : '0');
    } catch {
      // ignore quota error
    }
  }, [audioSinkTouched]);

  const handleSelectAudioSink = useCallback((deviceId: string) => {
    audioSinkTouchedRef.current = true;
    setAudioSinkTouched(true);
    setAudioSinkId(deviceId);
  }, []);

  // 音频输出设备：切换后立即作用于后续语音播报，并记住用户的选择。
  useEffect(() => {
    setPreferredAudioSink(audioSinkId || null);
    try {
      window.localStorage.setItem(STORAGE_AUDIO_SINK_KEY, audioSinkId);
    } catch {
      // ignore quota error
    }
  }, [audioSinkId]);

  // 麦克风输入设备：记住用户选择。
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_MIC_KEY, micId);
    } catch {
      // ignore quota error
    }
  }, [micId]);

  const handleSelectMic = useCallback((deviceId: string) => {
    setMicId(deviceId);
  }, []);

  const refreshAudioOutputs = useCallback(async (withLabels = false) => {
    if (audioOutputsRefreshingRef.current) return;
    audioOutputsRefreshingRef.current = true;
    setAudioOutputsRefreshing(true);

    const tryAutoSelect = (devices: AudioOutputDevice[]): boolean => {
      if (audioSinkTouchedRef.current || audioSinkIdRef.current) return false;
      if (devices.every((device) => device.label === '未命名输出设备')) return false;
      const bluetoothSpeaker = findLikelyBluetoothSpeaker(devices);
      if (!bluetoothSpeaker) return false;
      audioSinkIdRef.current = bluetoothSpeaker.deviceId;
      setAudioSinkId(bluetoothSpeaker.deviceId);
      setAudioOutputNotice(
        `已自动选择蓝牙音箱：${bluetoothSpeaker.label}。点「试听当前音色」确认声音是从音箱出来的。`
      );
      return true;
    };

    try {
      if (!supportsAudioOutputSelection()) {
        setAudioOutputs([]);
        setAudioOutputNotice(
          '当前浏览器不支持指定音频输出设备（需要 Chrome / Edge）。请先在系统声音设置里把蓝牙音箱设为默认输出，浏览器会跟随系统默认设备播放。'
        );
        return;
      }

      if (!window.isSecureContext || !navigator.mediaDevices?.enumerateDevices) {
        setAudioOutputs([]);
        setAudioOutputNotice(
          '当前页面无法枚举音频输出设备：请用 Chrome / Edge 打开 http://localhost:3000（非 localhost 的 http 地址会被浏览器当作非安全上下文而禁用设备接口）。'
        );
        return;
      }

      // 先立刻枚举一次（不触发权限弹窗），保证点击有即时反馈。
      const initial = await listAudioOutputDevices();
      setAudioOutputs(initial);
      const initialInputs = await listAudioInputDevices();
      setAudioInputs(initialInputs);

      if (initial.length === 0) {
        setAudioOutputNotice(
          '没有发现音频输出设备。请先在 Windows「设置 → 蓝牙和其他设备」中配对并连接蓝牙音箱，然后点「刷新设备列表」。'
        );
        return;
      }

      const namesMissing = initial.every((device) => device.label === '未命名输出设备');
      if (tryAutoSelect(initial)) return;

      if (withLabels && namesMissing) {
        setAudioOutputNotice(
          `已找到 ${initial.length} 个输出设备，正在请求麦克风权限以读取设备名称…（若浏览器弹出授权，请允许）`
        );
        const labeled = await withTimeout(requestAudioDeviceLabels(), 12_000);
        if (!labeled) {
          setAudioOutputNotice(
            `读取设备名称超时：浏览器可能仍在等待麦克风授权。请点击地址栏的麦克风图标允许后，再点一次「刷新设备列表」。`
          );
          return;
        }
        setAudioOutputs(labeled);
        const labeledInputs = await listAudioInputDevices();
        setAudioInputs(labeledInputs);
        if (tryAutoSelect(labeled)) return;
        setAudioOutputNotice(
          `已刷新：发现 ${labeled.length} 个音频输出设备，但没有识别到蓝牙音箱名称。请在下拉框里手动选择「小米手环多功能桌搭6389」。`
        );
        return;
      }

      setAudioOutputNotice(
        `已刷新：发现 ${initial.length} 个音频输出设备${
          namesMissing ? '（名称未显示，请点地址栏麦克风图标允许后重试）' : ''
        }。${audioSinkIdRef.current ? '' : '请在下拉框中选择蓝牙音箱。'}`
      );
    } finally {
      audioOutputsRefreshingRef.current = false;
      setAudioOutputsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (settingsOpen) void refreshAudioOutputs(false);
  }, [settingsOpen, refreshAudioOutputs]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_REMINDERS_KEY, JSON.stringify(reminders));
    } catch {
      // ignore quota error
    }
  }, [reminders]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_MESSAGES_KEY, JSON.stringify(messages.slice(-30)));
    } catch {
      // ignore quota error
    }
  }, [messages]);

  const handleSpeakMessage = useCallback(
    (text: string): Promise<void> => {
      return new Promise<void>((resolve) => {
        let settled = false;
        const done = () => {
          if (!settled) {
            settled = true;
            resolve();
          }
        };
        setApiError(null);
        speakWithDeepSeekTts(
          text,
          voiceId,
          speakerVolumeRef.current,
          () => setIsSpeaking(true),
          () => {
            setIsSpeaking(false);
            done();
          }
        ).then(
          () => {
            // 播放已开始，结束时由 onEnd 回调完成 resolve。
          },
          (err) => {
            setIsSpeaking(false);
            setApiError(
              err instanceof Error ? err.message : 'DeepSeek 云端语音合成失败，请稍后重试。'
            );
            done();
          }
        );
      });
    },
    [voiceId]
  );

  const handleToggleTts = useCallback(() => {
    setTtsEnabled((prev) => {
      if (prev) {
        stopSpeaking();
        setIsSpeaking(false);
      }
      return !prev;
    });
  }, []);

  const handleToggleSpeakerConnect = useCallback(() => {
    setSpeaker((prev) => {
      const { nextSpeaker, nextEmotion } = toggleSpeakerConnection(prev);
      setEmotion(nextEmotion);
      return nextSpeaker;
    });
  }, []);

  const handleSendMessage = useCallback(
    async (rawText?: string, viaVoice = false, speak = true): Promise<string | null> => {
      const text = (rawText ?? inputValue).trim();
      if (!text || isSending) return null;

      setApiError(null);
      if (!rawText) setInputValue('');

      const userMsg: ChatMessage = {
        id: `u_${Date.now()}`,
        role: 'user',
        content: text,
        timestamp: formatClockTime(),
        viaVoice,
      };

      const nextMessages = [...messages, userMsg];
      setMessages(nextMessages);
      setIsSending(true);
      setEmotion(looksLikeLookupRequest(text) ? 'busy' : 'thinking');

      try {
        const res = await fetch('/api/assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            reminders,
            // 当前用户消息会单独以 message 发送，历史里只带上更早的对话。
            history: nextMessages.slice(0, -1).slice(-6),
          }),
        });

        const data = (await res.json()) as {
          reply?: string;
          emotion?: string;
          newReminder?: { title?: string; time?: string; category?: string } | null;
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || '服务端响应异常，请稍后重试。');
        }

        const replyText = data.reply?.trim() || '我已收到你的请求。';
        const nextEmotion: AvatarEmotion =
          data.emotion && isValidEmotion(data.emotion) ? data.emotion : 'happy';

        const assistantMsg: ChatMessage = {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: replyText,
          timestamp: formatClockTime(),
          emotion: nextEmotion,
        };

        setMessages((prev) => [...prev, assistantMsg]);
        setEmotion(nextEmotion);

        if (data.newReminder?.title) {
          const created = createReminderItem(
            data.newReminder.title,
            data.newReminder.time ?? '18:00',
            data.newReminder.category ?? '语音提醒'
          );
          if (created) {
            setReminders((prev) => [created, ...prev]);
          }
        }

        if (speaker.status === 'triggered') {
          setSpeaker((prev) => ({ ...prev, status: 'connected' }));
        }

        if (ttsEnabled && speaker.status !== 'disconnected' && speak) {
          void handleSpeakMessage(replyText);
        }

        return replyText;
      } catch (err) {
        setEmotion('idle');
        setApiError(
          err instanceof Error ? err.message : '大模型请求失败，请检查配置。'
        );
        return null;
      } finally {
        setIsSending(false);
      }
    },
    [
      handleSpeakMessage,
      inputValue,
      isSending,
      messages,
      reminders,
      speaker.status,
      ttsEnabled,
    ]
  );

  const endCall = useCallback(() => {
    callActiveRef.current = false;
    setCallActive(false);
    loopRef.current?.stop();
    loopRef.current = null;
    captureRef.current?.cancel();
    stopSpeaking();
    setIsSpeaking(false);
    setMicPhase('idle');
    setSpeaker((prev) => ({ ...prev, status: 'connected' }));
    setEmotion('idle');
  }, []);

  const handleToggleMic = useCallback(async () => {
    // 通话模式下点击麦克风（或 UI）视为挂断。
    if (callActiveRef.current) {
      endCall();
      return;
    }

    if (micPhase === 'transcribing' || micPhase === 'starting') return;

    if (micPhase === 'recording') {
      micPendingStopRef.current = true;
      setMicPhase('transcribing');
      if (captureRef.current) {
        captureRef.current.stop();
      }
      return;
    }

    setApiError(null);
    setEmotion('listening');
    stopSpeaking();
    setIsSpeaking(false);
    setMicPhase('starting');
    micPendingStopRef.current = false;

    const handle = await startVoiceCapture({
      onTranscript: (transcript) => {
        setInputValue(transcript);
        void handleSendMessage(transcript, true);
      },
      onError: (errMessage) => {
        setApiError(errMessage);
        setEmotion('idle');
      },
      onEnd: () => {
        captureRef.current = null;
        micPendingStopRef.current = false;
        setMicPhase('idle');
      },
      deviceId: micId || undefined,
    });

    if (!handle) {
      setMicPhase('idle');
      return;
    }

    if (micPendingStopRef.current) {
      micPendingStopRef.current = false;
      captureRef.current = null;
      handle.cancel();
      setMicPhase('idle');
      setEmotion('idle');
      return;
    }

    captureRef.current = handle;
    setMicPhase('recording');
  }, [endCall, handleSendMessage, micId, micPhase]);

  const respondToText = useCallback(
    async (text: string) => {
      if (!callActiveRef.current) return;
      const reply = await handleSendMessage(text, true, false);
      if (!reply || !callActiveRef.current) return;
      if (ttsEnabled && speaker.status !== 'disconnected') {
        await handleSpeakMessage(reply);
      }
    },
    [handleSendMessage, handleSpeakMessage, speaker.status, ttsEnabled]
  );

  const startCall = useCallback(() => {
    callActiveRef.current = true;
    setCallActive(true);
    setSpeaker((prev) => ({ ...prev, status: 'connected' }));
    void playSpeakerWakeChime(speaker.volume);
    setEmotion('listening');

    void (async () => {
      const loop = await startConversationLoop({
        deviceId: micId || undefined,
        onSpeechStart: () => {
          if (!callActiveRef.current) return;
          stopSpeaking();
          setIsSpeaking(false);
          setEmotion('listening');
        },
        onTranscript: (text) => {
          void respondToText(text);
        },
        onError: (message) => {
          if (callActiveRef.current) setApiError(message);
        },
      });

      if (!loop) {
        if (callActiveRef.current) endCall();
        return;
      }
      if (!callActiveRef.current) {
        loop.stop();
        return;
      }
      loopRef.current = loop;
    })();
  }, [endCall, micId, respondToText, speaker.volume]);

  const toggleCall = useCallback(() => {
    if (callActiveRef.current) {
      endCall();
    } else {
      startCall();
    }
  }, [endCall, startCall]);

  // 音箱媒体键：桌面版通过 preload IPC 接收全局快捷键事件，浏览器走 MediaSession。
  // 注意：不再用「近静音保活」常驻占用音频输出；空闲时释放，通话/播报时才占用。
  useEffect(() => {
    if (isDesktopRuntime) {
      const unsubscribe = window.lumiDesktop?.onSpeakerKey(() => toggleCall());
      return unsubscribe ?? (() => {});
    }
    return registerSpeakerMediaButtonListener(() => {
      toggleCall();
    });
  }, [isDesktopRuntime, toggleCall]);

  // Scheduled reminder background check every 5s
  const triggerDueReminderAlert = useCallback(
    (item: ReminderItem) => {
      firedReminderIdsRef.current.add(item.id);
      setActiveReminderBanner(item);
      setEmotion('alert');
      void playSpeakerWakeChime(speaker.volume);

      const alertText = `定时提醒时间到了：${item.time}，${item.title}。`;
      setMessages((prev) => [
        ...prev,
        {
          id: `rem_alert_${Date.now()}`,
          role: 'assistant',
          content: alertText,
          timestamp: formatClockTime(),
          emotion: 'alert',
        },
      ]);

      if (ttsEnabled && speaker.status !== 'disconnected') {
        void handleSpeakMessage(alertText);
      }
    },
    [handleSpeakMessage, speaker.status, speaker.volume, ttsEnabled]
  );

  useEffect(() => {
    const checkReminders = () => {
      const nowClock = formatClockTime(new Date());
      const due = findDueReminders(reminders, nowClock, firedReminderIdsRef.current);
      if (due.length > 0) {
        triggerDueReminderAlert(due[0]);
      }
    };

    const timer = window.setInterval(checkReminders, 5000);
    return () => window.clearInterval(timer);
  }, [reminders, triggerDueReminderAlert]);

  // 待机时让表情偶尔自然变化（发呆、无聊、困倦等），避免长时间单调眨眼。
  const isStandby =
    !isSending &&
    !isSpeaking &&
    micPhase === 'idle' &&
    !callActive &&
    activeReminderBanner === null;

  useEffect(() => {
    if (!isStandby) return;
    const delay = 6500 + Math.random() * 2500;
    const timer = window.setTimeout(() => {
      if (isIdleEmotion(emotion)) {
        idleCycleIndexRef.current += 1;
        setEmotion(nextIdleEmotion(idleCycleIndexRef.current));
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [isStandby, emotion]);

  useEffect(() => {
    return () => {
      captureRef.current?.cancel();
      stopSpeaking();
    };
  }, []);

  const handlePatAvatar = useCallback(() => {
    const reply = pickAffectionateReply(patCountRef.current++);
    setEmotion('affectionate');
    setMessages((prev) => [
      ...prev,
      {
        id: `aff_${Date.now()}`,
        role: 'assistant',
        content: reply,
        timestamp: formatClockTime(),
        emotion: 'affectionate',
      },
    ]);
    if (ttsEnabled && speaker.status !== 'disconnected') {
      void handleSpeakMessage(reply);
    }
  }, [handleSpeakMessage, speaker.status, ttsEnabled]);

  const handleToggleReminder = useCallback((id: string) => {
    setReminders((prev) =>
      prev.map((r) => (r.id === id ? { ...r, completed: !r.completed } : r))
    );
  }, []);

  const handleAddReminder = useCallback(
    (title: string, time: string, category = '日程') => {
      const item = createReminderItem(title, time, category);
      if (!item) return;
      setReminders((prev) => [item, ...prev]);
      setEmotion('alert');
    },
    []
  );

  const handleDeleteReminder = useCallback((id: string) => {
    setReminders((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const handlePairRealBluetooth = useCallback(async () => {
    setBluetoothNotice(null);
    setIsPairingBluetooth(true);
    try {
      const paired = await pairRealBluetoothDevice();
      setSpeaker((prev) => ({
        ...prev,
        deviceName: paired.name,
        batteryPercent: paired.batteryPercent,
        status: 'connected',
        isRealBluetooth: true,
      }));
      setEmotion('happy');
      void playSpeakerWakeChime(speaker.volume);
      setBluetoothNotice(`已成功配对蓝牙设备：${paired.name}`);
    } catch (err) {
      setBluetoothNotice(
        err instanceof Error ? err.message : '未能完成蓝牙设备配对。'
      );
    } finally {
      setIsPairingBluetooth(false);
    }
  }, [speaker.volume]);

  return (
    <div className="min-h-screen flex flex-col bg-[#EEF3F8] text-[#0F172A]">
      {/* Top Bar Contract: 3 zones (Wordmark — 4 concise single-line links — 1 primary CTA) */}
      <header className="sticky top-0 z-40 border-b border-white/80 bg-white/85 backdrop-blur-xl">
        <div className="max-w-[1440px] mx-auto px-4 md:px-6 h-[68px] flex items-center justify-between gap-4 md:gap-8">
          <a
            href="#top"
            onClick={(e) => e.preventDefault()}
            className="font-geometric text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
          >
            LumiDesk
          </a>

          <nav
            aria-label="主导航"
            className="flex items-center gap-3 md:gap-6 overflow-x-auto no-scrollbar"
          >
            <button
              type="button"
              onClick={handlePatAvatar}
              className="text-xs md:text-sm font-medium text-[#475569] hover:text-[#2563EB] transition-colors whitespace-nowrap shrink-0"
            >
              情感互动
            </button>
            <button
              type="button"
              onClick={() => {
                const next = reminders.find((r) => !r.completed) ?? reminders[0];
                if (next) triggerDueReminderAlert(next);
              }}
              className="text-xs md:text-sm font-medium text-[#475569] hover:text-[#2563EB] transition-colors whitespace-nowrap shrink-0"
            >
              测试提醒播报
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="text-xs md:text-sm font-medium text-[#475569] hover:text-[#2563EB] transition-colors whitespace-nowrap shrink-0"
            >
              蓝牙与语音
            </button>
            <button
              type="button"
              onClick={handleToggleMic}
              className="text-xs md:text-sm font-medium text-[#475569] hover:text-[#2563EB] transition-colors whitespace-nowrap shrink-0"
            >
              {micPhase === 'recording'
                ? '停止录音并识别'
                : micPhase === 'transcribing' || micPhase === 'starting'
                  ? 'DeepSeek 识别中...'
                  : '语音对话'}
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={toggleCall}
              className={`px-4 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                callActive
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-[#0F172A] text-white hover:bg-[#1E293B]'
              }`}
            >
              {callActive ? '通话中 · 挂断' : '音箱键通话'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <SpatialBentoAssistant
          emotion={emotion}
          onSelectEmotion={setEmotion}
          onPatAvatar={handlePatAvatar}
          speaker={speaker}
          onToggleSpeakerConnect={handleToggleSpeakerConnect}
          onSpeakerButtonTrigger={toggleCall}
          callActive={callActive}
          onVolumeChange={(volume) => setSpeaker((prev) => ({ ...prev, volume }))}
          onOpenSettings={() => setSettingsOpen(true)}
          messages={messages}
          reminders={reminders}
          onToggleReminder={handleToggleReminder}
          onAddReminder={handleAddReminder}
          onDeleteReminder={handleDeleteReminder}
          onTestReminderAlert={triggerDueReminderAlert}
          inputValue={inputValue}
          onInputChange={setInputValue}
          onSendMessage={handleSendMessage}
          isSending={isSending}
          isSpeaking={isSpeaking}
          ttsEnabled={ttsEnabled}
          voiceId={voiceId}
          onToggleTts={handleToggleTts}
          onSpeakMessage={handleSpeakMessage}
          micPhase={micPhase}
          onToggleMic={handleToggleMic}
          audioOutputLabel={audioOutputLabel}
          apiError={apiError}
          activeReminderBanner={activeReminderBanner}
          onDismissReminderBanner={() => setActiveReminderBanner(null)}
        />
      </main>

      <HardwareSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        speaker={speaker}
        onPairRealBluetooth={handlePairRealBluetooth}
        isPairingBluetooth={isPairingBluetooth}
        bluetoothNotice={bluetoothNotice}
        voiceId={voiceId}
        onChangeVoiceId={setVoiceId}
        audioOutputs={audioOutputs}
        audioSinkId={audioSinkId}
        audioOutputLabel={audioOutputLabel}
        audioOutputNotice={audioOutputNotice}
        sinkSupported={supportsAudioOutputSelection()}
        onSelectAudioSink={handleSelectAudioSink}
        audioInputs={audioInputs}
        micId={micId}
        onSelectMic={handleSelectMic}
        onRefreshAudioOutputs={() => void refreshAudioOutputs(true)}
        audioOutputsRefreshing={audioOutputsRefreshing}
        onTestVoice={() => void handleSpeakMessage('你好，我是 LumiDesk 智能桌面助手，当前语音会从所选音频输出设备播放。')}
        onClearHistory={() => {
          setMessages(INITIAL_MESSAGES);
          setApiError(null);
        }}
      />
    </div>
  );
}
