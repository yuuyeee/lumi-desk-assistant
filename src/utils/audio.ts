import type { AudioOutputDevice, DeepSeekVoiceId } from '../types/assistant';
import { sanitizeTextForSpeech } from './assistantLogic';

let currentTtsCtx: AudioContext | null = null;
let currentTtsGain: GainNode | null = null;
let currentTtsOnEnd: (() => void) | null = null;
let preferredSinkId: string | null = null;

/** 单次语音输入的录音上限，DeepSeek ASR 单次最长支持 120 秒，这里留出转码余量。 */
const MAX_RECORD_MS = 60_000;

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/** 设置语音播报使用的音频输出设备（空字符串/null 表示系统默认输出）。 */
export function setPreferredAudioSink(deviceId: string | null): void {
  preferredSinkId = deviceId && deviceId.trim() ? deviceId : null;
}

export function getPreferredAudioSink(): string | null {
  return preferredSinkId;
}

/** 浏览器是否支持把音频指定到某个输出设备（Chrome / Edge 支持，Safari 不支持）。 */
export function supportsAudioOutputSelection(): boolean {
  return typeof HTMLAudioElement !== 'undefined' && 'setSinkId' in HTMLAudioElement.prototype;
}

/** 列出系统里的音频输出设备（蓝牙音箱需要先在操作系统中配对连接）。 */
export async function listAudioOutputDevices(): Promise<AudioOutputDevice[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return [];
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((device) => device.kind === 'audiooutput')
      .map((device) => ({
        deviceId: device.deviceId,
        label: device.label || '未命名输出设备',
      }));
  } catch {
    return [];
  }
}

/** 列出系统里的音频输入设备（麦克风）。 */
export async function listAudioInputDevices(): Promise<AudioOutputDevice[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return [];
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((device) => device.kind === 'audioinput')
      .map((device) => ({
        deviceId: device.deviceId,
        label: device.label || '未命名输入设备',
      }));
  } catch {
    return [];
  }
}

/**
 * 浏览器只有在获得麦克风权限后才暴露设备名称，这里请求一次麦克风并立刻释放，
 * 用于让设置面板显示「XX 蓝牙音箱」这类可读名称。
 */
export async function requestAudioDeviceLabels(): Promise<AudioOutputDevice[]> {
  try {
    if (navigator.mediaDevices?.getUserMedia) {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
    }
  } catch {
    // 用户拒绝授权时仍继续枚举，只是名称为空。
  }
  return listAudioOutputDevices();
}

async function applyPreferredSink(element: HTMLMediaElement): Promise<void> {
  if (!preferredSinkId || !supportsAudioOutputSelection()) return;
  const sinkable = element as HTMLMediaElement & { setSinkId: (id: string) => Promise<void> };
  await sinkable.setSinkId(preferredSinkId);
}

export async function playSpeakerWakeChime(volumePercent = 68): Promise<void> {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    // Chrome 110+ 支持把 WebAudio 也路由到指定输出设备。
    if (preferredSinkId && 'setSinkId' in ctx) {
      try {
        await (ctx as AudioContext & { setSinkId: (id: string) => Promise<void> }).setSinkId(
          preferredSinkId
        );
      } catch {
        // 设备不可用时退回系统默认输出。
      }
    }
    const gainValue = Math.max(0.02, Math.min(0.25, (volumePercent / 100) * 0.18));
    const now = ctx.currentTime;

    const notes = [587.33, 880]; // D5 -> A5 pleasant desktop chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.085);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.085);
      gain.gain.exponentialRampToValueAtTime(gainValue, now + idx * 0.085 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.085 + 0.24);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.085);
      osc.stop(now + idx * 0.085 + 0.26);
    });

    setTimeout(() => {
      ctx.close().catch(() => undefined);
    }, 600);
  } catch {
    // Ignore browser autoplay restrictions
  }
}

export function stopSpeaking(): void {
  if (currentTtsCtx) {
    const ctx = currentTtsCtx;
    currentTtsCtx = null;
    currentTtsGain = null;
    void ctx.close().catch(() => undefined);
  }
  // 让等待「朗读结束」的调用方（通话循环、打断）在停止时也能 resolve。
  if (currentTtsOnEnd) {
    const done = currentTtsOnEnd;
    currentTtsOnEnd = null;
    done();
  }
}

/** 实时调整「正在播放」的那段语音的音量（拖动音量滑块时立即生效）。 */
export function setLiveVolume(volumePercent: number): void {
  if (currentTtsGain) {
    currentTtsGain.gain.value = Math.max(0, Math.min(1, volumePercent / 100));
  }
}

/** 通过服务端代理调用 DeepSeek 云端语音合成（/v1/tools/tts），固定走云端 API。 */
export async function speakWithDeepSeekTts(
  text: string,
  voiceId: DeepSeekVoiceId,
  volumePercent: number,
  onStart?: () => void,
  onEnd?: () => void
): Promise<void> {
  stopSpeaking();
  const clean = sanitizeTextForSpeech(text);
  if (!clean) {
    onEnd?.();
    return;
  }

  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: clean, voiceId }),
  });

  const data = (await res.json()) as { audioBase64?: string; mimeType?: string; error?: string };
  if (!res.ok || !data.audioBase64) {
    throw new Error(data.error || 'DeepSeek 语音合成请求失败');
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('当前浏览器不支持音频播放。');
  }

  const ctx = new AudioCtx();
  currentTtsCtx = ctx;
  // 路由到所选输出设备（蓝牙音箱）。
  if (preferredSinkId && 'setSinkId' in ctx) {
    try {
      await (ctx as AudioContext & { setSinkId: (id: string) => Promise<void> }).setSinkId(
        preferredSinkId
      );
    } catch {
      // 设备不可用时退回系统默认输出。
    }
  }
  await ctx.resume().catch(() => undefined);

  let buffer: AudioBuffer;
  try {
    buffer = await ctx.decodeAudioData(base64ToArrayBuffer(data.audioBase64));
  } catch {
    currentTtsCtx = null;
    void ctx.close().catch(() => undefined);
    throw new Error('语音音频解析失败，请重试。');
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const gain = ctx.createGain();
  gain.gain.value = Math.max(0, Math.min(1, volumePercent / 100));
  source.connect(gain);
  gain.connect(ctx.destination);
  currentTtsGain = gain;

  const finish = () => {
    if (currentTtsCtx === ctx) currentTtsCtx = null;
    if (currentTtsGain === gain) currentTtsGain = null;
    if (currentTtsOnEnd === onEnd) currentTtsOnEnd = null;
    void ctx.close().catch(() => undefined);
    onEnd?.();
  };

  source.onended = finish;
  currentTtsOnEnd = onEnd ?? null;

  source.start();
  onStart?.();
}

export interface VoiceCaptureHandle {
  /** 结束录音并上传识别。 */
  stop: () => void;
  /** 放弃本次录音，不上传。 */
  cancel: () => void;
}

export interface VoiceCaptureOptions {
  onTranscript: (text: string) => void;
  onError: (message: string) => void;
  onEnd: () => void;
  maxDurationMs?: number;
  /** 指定录音用的麦克风 deviceId；缺省使用系统默认麦克风。 */
  deviceId?: string;
  /** 检测到说话后，持续静音这么久（毫秒）就自动结束本次录音并转写。默认 1400。 */
  silenceTimeoutMs?: number;
}

interface RecorderMime {
  mimeType: string;
  extension: string;
}

function pickRecorderMime(): RecorderMime | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates: RecorderMime[] = [
    { mimeType: 'audio/webm;codecs=opus', extension: 'webm' },
    { mimeType: 'audio/webm', extension: 'webm' },
    { mimeType: 'audio/ogg;codecs=opus', extension: 'ogg' },
    { mimeType: 'audio/mp4', extension: 'mp4' },
  ];
  for (const candidate of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(candidate.mimeType)) return candidate;
    } catch {
      // Ignore and try the next candidate.
    }
  }
  return null;
}

function microphoneErrorMessage(error: unknown): string {
  const name = (error as { name?: string } | null)?.name ?? '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return '麦克风权限被拒绝，请在浏览器地址栏允许本页面使用麦克风后重试。';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return '未检测到可用麦克风，请连接麦克风或蓝牙音箱的麦克风后重试。';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return '麦克风被其他程序占用，请关闭占用麦克风的应用后重试。';
  }
  if (name === 'OverconstrainedError') {
    return '所选麦克风当前不可用，请到「蓝牙与语音」里重新选择输入设备。';
  }
  return '无法访问麦克风，请检查系统录音设备与浏览器权限设置。';
}

/**
 * 录音 → 浏览器内转成 16 kHz 单声道 WAV → 调用服务端 DeepSeek ASR 识别。
 * 固定使用云端语音识别，不再使用浏览器内置 Web Speech。
 */
export async function startVoiceCapture(
  options: VoiceCaptureOptions
): Promise<VoiceCaptureHandle | null> {
  const { onTranscript, onError, onEnd, maxDurationMs = MAX_RECORD_MS, deviceId, silenceTimeoutMs = 1400 } = options;

  if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    onError('当前浏览器无法访问麦克风录音，请使用 Chrome / Edge 等现代浏览器。');
    onEnd();
    return null;
  }
  if (typeof MediaRecorder === 'undefined') {
    onError('当前浏览器不支持 MediaRecorder 录音，请更换 Chrome / Edge 后重试。');
    onEnd();
    return null;
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
  } catch (error) {
    onError(microphoneErrorMessage(error));
    onEnd();
    return null;
  }

  const mime = pickRecorderMime();
  let recorder: MediaRecorder;
  try {
    recorder = mime ? new MediaRecorder(stream, { mimeType: mime.mimeType }) : new MediaRecorder(stream);
  } catch {
    stream.getTracks().forEach((track) => track.stop());
    onError('无法启动录音设备，请更换浏览器后重试。');
    onEnd();
    return null;
  }

  const chunks: Blob[] = [];
  let finalizing = false;
  let cancelled = false;
  let autoStopTimer: number | undefined;
  let hasStopped = false;
  let levelTimer: number | undefined;
  let analyserCtx: AudioContext | null = null;

  recorder.ondataavailable = (event: BlobEvent) => {
    if (event.data && event.data.size > 0) chunks.push(event.data);
  };

  const finalize = async () => {
    if (finalizing) return;
    finalizing = true;
    if (autoStopTimer) window.clearTimeout(autoStopTimer);
    if (levelTimer) window.clearInterval(levelTimer);
    if (analyserCtx) {
      void analyserCtx.close().catch(() => undefined);
      analyserCtx = null;
    }
    stream.getTracks().forEach((track) => track.stop());

    const recordedType = recorder.mimeType || mime?.mimeType || 'audio/webm';
    const blob = new Blob(chunks, { type: recordedType });

    if (cancelled) {
      onEnd();
      return;
    }
    if (blob.size < 1024) {
      onError('没有录到有效语音，请按住说话并靠近麦克风后重试。');
      onEnd();
      return;
    }

    try {
      const audioBase64 = await transcodeToWavBase64(blob);
      const res = await fetch('/api/asr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioBase64, mimeType: 'audio/wav' }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok || !data.text) {
        throw new Error(data.error || 'DeepSeek 语音识别失败，请重试。');
      }
      onTranscript(data.text.trim());
    } catch (error) {
      onError(error instanceof Error ? error.message : 'DeepSeek 语音识别失败，请重试。');
    } finally {
      onEnd();
    }
  };

  recorder.onstop = () => {
    void finalize();
  };

  recorder.onerror = () => {
    cancelled = true;
    onError('录音过程中出现错误，请重新录制。');
    if (!hasStopped) {
      hasStopped = true;
      try {
        recorder.stop();
      } catch {
        // ignore
      }
    }
  };

  try {
    recorder.start(250);
  } catch {
    stream.getTracks().forEach((track) => track.stop());
    onError('无法开始录音，请检查麦克风是否可用。');
    onEnd();
    return null;
  }

  const stop = () => {
    if (hasStopped) return;
    hasStopped = true;
    if (autoStopTimer) window.clearTimeout(autoStopTimer);
    try {
      recorder.stop();
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      void finalize();
    }
  };

  // 静音检测（VAD）：检测到「开始说话 → 持续静音」就自动结束，进入转写+回复，
  // 从而在通话模式里实现连续双向对话，无需手动结束每句话。
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (AudioCtx) {
    try {
      analyserCtx = new AudioCtx();
      void analyserCtx.resume().catch(() => undefined);
      const sourceNode = analyserCtx.createMediaStreamSource(stream);
      const analyser = analyserCtx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.5;
      sourceNode.connect(analyser);

      const buffer = new Uint8Array(analyser.fftSize);
      const THRESHOLD = 0.035;
      const MIN_SPEECH_MS = 300;
      let hadSpeech = false;
      let speechStartedAt = 0;
      let lastVoiceAt = 0;

      levelTimer = window.setInterval(() => {
        analyser.getByteTimeDomainData(buffer);
        let sum = 0;
        for (let i = 0; i < buffer.length; i += 1) {
          const value = (buffer[i] - 128) / 128;
          sum += value * value;
        }
        const rms = Math.sqrt(sum / buffer.length);
        const now = Date.now();

        if (rms > THRESHOLD) {
          lastVoiceAt = now;
          if (!hadSpeech) {
            hadSpeech = true;
            speechStartedAt = now;
          }
          return;
        }
        if (hadSpeech && now - speechStartedAt > MIN_SPEECH_MS && now - lastVoiceAt > silenceTimeoutMs) {
          stop();
        }
      }, 80);
    } catch {
      analyserCtx = null;
    }
  }

  autoStopTimer = window.setTimeout(stop, Math.min(Math.max(maxDurationMs, 3_000), MAX_RECORD_MS));

  return {
    stop,
    cancel: () => {
      cancelled = true;
      stop();
    },
  };
}

export interface BargeDetectorHandle {
  stop: () => void;
}

/**
 * 打断检测：在助手朗读期间持续监听麦克风（开启回声消除），一旦检测到用户
 * 连续说话（约 250ms），就触发 onBarge（由调用方立即停掉朗读并转为聆听）。
 * 与录音不同，这里只做音量分析，不保存音频。
 */
export async function startBargeDetector(
  onBarge: () => void,
  deviceId?: string
): Promise<BargeDetectorHandle | null> {
  if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) return null;

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
  } catch {
    return null;
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    stream.getTracks().forEach((track) => track.stop());
    return null;
  }

  let ctx: AudioContext;
  try {
    ctx = new AudioCtx();
    void ctx.resume().catch(() => undefined);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.4;
    ctx.createMediaStreamSource(stream).connect(analyser);

    const buffer = new Uint8Array(analyser.fftSize);
    const THRESHOLD = 0.06; // 高于正常 VAD 阈值，降低被自己朗读声误触发。
    let voiceSince = 0;
    let fired = false;
    let stopped = false;

    const interval = window.setInterval(() => {
      if (stopped) return;
      analyser.getByteTimeDomainData(buffer);
      let sum = 0;
      for (let i = 0; i < buffer.length; i += 1) {
        const value = (buffer[i] - 128) / 128;
        sum += value * value;
      }
      const rms = Math.sqrt(sum / buffer.length);

      if (rms > THRESHOLD) {
        if (!voiceSince) voiceSince = Date.now();
        else if (!fired && Date.now() - voiceSince > 250) {
          fired = true;
          onBarge();
        }
      } else {
        voiceSince = 0;
      }
    }, 60);

    return {
      stop: () => {
        if (stopped) return;
        stopped = true;
        window.clearInterval(interval);
        stream.getTracks().forEach((track) => track.stop());
        void ctx.close().catch(() => undefined);
      },
    };
  } catch {
    stream.getTracks().forEach((track) => track.stop());
    return null;
  }
}

export interface ConversationLoopHandle {
  stop: () => void;
}

export interface ConversationLoopOptions {
  deviceId?: string;
  silenceTimeoutMs?: number;
  /** 检测到用户开始说话（用于打断朗读）。 */
  onSpeechStart: () => void;
  /** 一段完整语音识别完成后返回文本。 */
  onTranscript: (text: string) => void;
  onError: (message: string) => void;
}

/**
 * 连续对话循环：全程保持麦克风打开（带回声消除），实时做 VAD 分段。
 * 用户开口 → onSpeechStart（打断）→ 分段录音 → 静音结束 → 转写 → onTranscript。
 * 这样「打断说的话」会被直接录制并处理，无需等上一条播完。
 */
export async function startConversationLoop(
  options: ConversationLoopOptions
): Promise<ConversationLoopHandle | null> {
  const { deviceId, silenceTimeoutMs = 1400, onSpeechStart, onTranscript, onError } = options;

  if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    onError('当前浏览器无法访问麦克风录音，请使用 Chrome / Edge 等现代浏览器。');
    return null;
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
  } catch (error) {
    onError(microphoneErrorMessage(error));
    return null;
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    stream.getTracks().forEach((track) => track.stop());
    onError('当前浏览器不支持音频分析。');
    return null;
  }

  let ctx: AudioContext;
  try {
    ctx = new AudioCtx();
    void ctx.resume().catch(() => undefined);

    const sampleRate = ctx.sampleRate;
    const source = ctx.createMediaStreamSource(stream);
    const processor = ctx.createScriptProcessor(4096, 1, 1);
    const mute = ctx.createGain();
    mute.gain.value = 0;
    source.connect(processor);
    processor.connect(mute);
    mute.connect(ctx.destination);

    // 预录缓冲：把「检测到你开口」之前约 1.5 秒的音频也带进去，
    // 这样打断时最前面那句（此时助手还在朗读）不会丢。
    const PRE_ROLL_SECONDS = 1.5;
    const THRESHOLD = 0.04;
    const preRollSamples = Math.round(sampleRate * PRE_ROLL_SECONDS);
    const keepIdleSamples = Math.round(sampleRate * 6);

    const chunks: Array<{ start: number; data: Float32Array }> = [];
    let totalSamples = 0;
    let speaking = false;
    let speechStartSample = 0;
    let silentSamples = 0;
    let stopped = false;
    let processing = false;

    const resampleLinear = (input: Float32Array, fromRate: number, toRate: number): Float32Array => {
      if (fromRate === toRate || input.length === 0) return input;
      const ratio = fromRate / toRate;
      const length = Math.max(1, Math.round(input.length / ratio));
      const output = new Float32Array(length);
      for (let i = 0; i < length; i += 1) {
        const position = i * ratio;
        const index = Math.floor(position);
        const fraction = position - index;
        const a = input[Math.min(index, input.length - 1)];
        const b = input[Math.min(index + 1, input.length - 1)];
        output[i] = a + (b - a) * fraction;
      }
      return output;
    };

    const trimChunks = () => {
      const floor = speaking
        ? Math.max(0, speechStartSample - preRollSamples)
        : totalSamples - keepIdleSamples;
      while (chunks.length > 0 && chunks[0].start + chunks[0].data.length <= floor) {
        chunks.shift();
      }
    };

    const collectRange = (startSample: number, endSample: number): Float32Array => {
      const output = new Float32Array(endSample - startSample);
      for (const chunk of chunks) {
        const chunkStart = chunk.start;
        const chunkEnd = chunkStart + chunk.data.length;
        if (chunkEnd <= startSample || chunkStart >= endSample) continue;
        const from = Math.max(startSample, chunkStart);
        const to = Math.min(endSample, chunkEnd);
        output.set(chunk.data.subarray(from - chunkStart, to - chunkStart), from - startSample);
      }
      return output;
    };

    const finalizeRange = async (startSample: number, endSample: number) => {
      if (processing) return;
      if (endSample - startSample < Math.round(sampleRate * 0.25)) return;
      processing = true;
      try {
        // 先同步取出样本，避免后续录音继续写入/裁剪影响本次结果。
        const samples = collectRange(startSample, endSample);
        const resampled = resampleLinear(samples, sampleRate, 16000);
        const pcm = floatToInt16(resampled);
        const wav = encodeWav16BitMono(pcm, 16000);
        const audioBase64 = arrayBufferToBase64(wav);
        const res = await fetch('/api/asr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ audioBase64, mimeType: 'audio/wav' }),
        });
        const data = (await res.json()) as { text?: string; error?: string };
        if (res.status === 422) return; // 空识别（环境噪音）静默忽略。
        if (!res.ok || !data.text) {
          throw new Error(data.error || 'DeepSeek 语音识别失败，请重试。');
        }
        onTranscript(String(data.text).trim());
      } catch (error) {
        onError(error instanceof Error ? error.message : 'DeepSeek 语音识别失败，请重试。');
      } finally {
        processing = false;
      }
    };

    processor.onaudioprocess = (event) => {
      if (stopped) return;
      const input = event.inputBuffer.getChannelData(0);
      const data = new Float32Array(input.length);
      data.set(input);
      chunks.push({ start: totalSamples, data });
      totalSamples += data.length;

      let sum = 0;
      for (let i = 0; i < data.length; i += 1) sum += data[i] * data[i];
      const rms = Math.sqrt(sum / data.length);

      if (rms > THRESHOLD) {
        silentSamples = 0;
        if (!speaking) {
          speaking = true;
          speechStartSample = totalSamples - data.length;
          onSpeechStart();
        }
      } else if (speaking) {
        silentSamples += data.length;
        if ((silentSamples / sampleRate) * 1000 >= silenceTimeoutMs) {
          speaking = false;
          const endSample = totalSamples - silentSamples;
          const startSample = Math.max(0, speechStartSample - preRollSamples);
          void finalizeRange(startSample, endSample);
          silentSamples = 0;
        }
      }
      trimChunks();
    };

    return {
      stop: () => {
        if (stopped) return;
        stopped = true;
        processor.onaudioprocess = null;
        try {
          source.disconnect();
        } catch {
          // ignore
        }
        try {
          processor.disconnect();
        } catch {
          // ignore
        }
        try {
          mute.disconnect();
        } catch {
          // ignore
        }
        stream.getTracks().forEach((track) => track.stop());
        void ctx.close().catch(() => undefined);
      },
    };
  } catch {
    stream.getTracks().forEach((track) => track.stop());
    return null;
  }
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

function encodeWav16BitMono(samples: Int16Array, sampleRate: number): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(view, 36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    view.setInt16(offset, samples[i], true);
    offset += 2;
  }
  return buffer;
}

function floatToInt16(channel: Float32Array): Int16Array {
  const output = new Int16Array(channel.length);
  for (let i = 0; i < channel.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, channel[i]));
    output[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  return output;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return window.btoa(binary);
}

/**
 * 浏览器录音（webm/ogg/mp4）→ 解码 → 重采样为 16 kHz 单声道 → 16 位 PCM WAV。
 * DeepSeek ASR 只接受 16 位 PCM WAV 或 Ogg Opus，因此这里统一转成 WAV。
 */
async function transcodeToWavBase64(blob: Blob): Promise<string> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('当前浏览器不支持音频解码，请更换 Chrome / Edge 后重试。');
  }

  const arrayBuffer = await blob.arrayBuffer();
  const decodeCtx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await decodeCtx.decodeAudioData(arrayBuffer);
  } catch {
    throw new Error('无法解析录音数据，请重新录制。');
  } finally {
    await decodeCtx.close().catch(() => undefined);
  }

  const targetRate = 16_000;
  const frames = Math.max(1, Math.ceil(decoded.duration * targetRate));
  const offline = new OfflineAudioContext(1, frames, targetRate);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start(0);

  const rendered = await offline.startRendering();
  const samples = floatToInt16(rendered.getChannelData(0));
  return arrayBufferToBase64(encodeWav16BitMono(samples, targetRate));
}

export interface RealBluetoothResult {
  name: string;
  batteryPercent: number | null;
}

export function isWebBluetoothSupported(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

export async function pairRealBluetoothDevice(): Promise<RealBluetoothResult> {
  const nav = navigator as unknown as {
    bluetooth?: {
      requestDevice: (opts: {
        acceptAllDevices: boolean;
        optionalServices?: string[];
      }) => Promise<{
        name?: string;
        gatt?: {
          connect: () => Promise<{
            getPrimaryService: (svc: string) => Promise<{
              getCharacteristic: (char: string) => Promise<{
                readValue: () => Promise<DataView>;
              }>;
            }>;
          }>;
        };
      }>;
    };
  };

  if (!nav.bluetooth) {
    throw new Error('当前浏览器环境不支持 Web Bluetooth API，请使用桌面版 Chrome / Edge 或使用模拟按键模式。');
  }

  const device = await nav.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: ['battery_service', 'generic_access'],
  });

  let batteryPercent: number | null = null;
  try {
    if (device.gatt) {
      const server = await device.gatt.connect();
      const batteryService = await server.getPrimaryService('battery_service');
      const batteryLevel = await batteryService.getCharacteristic('battery_level');
      const value = await batteryLevel.readValue();
      batteryPercent = value.getUint8(0);
    }
  } catch {
    // Device may not expose GATT battery_service over BLE
  }

  return {
    name: device.name || '已配对蓝牙音箱',
    batteryPercent,
  };
}

function silentWavDataUrl(durationSeconds = 0.3, sampleRate = 8000): string {
  const samples = Math.max(1, Math.floor(durationSeconds * sampleRate));
  const buffer = new ArrayBuffer(44 + samples * 2);
  const view = new DataView(buffer);
  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  write(0, 'RIFF');
  view.setUint32(4, 36 + samples * 2, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, samples * 2, true);
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:audio/wav;base64,${window.btoa(binary)}`;
}

let keepAliveAudio: HTMLAudioElement | null = null;
let keepAliveActive = false;

/**
 * 让浏览器始终持有一个正在播放的（近静音）媒体会话，这样 Windows 才会把
 * 蓝牙音箱 AVRCP 的播放/暂停/切歌按键路由到本页面的 MediaSession 事件。
 * 必须在用户手势之后调用（否则自动播放会被浏览器拦截）。
 */
export function ensureSpeakerChannelAlive(): void {
  if (keepAliveActive || typeof window === 'undefined') return;
  keepAliveActive = true;
  try {
    const audio = new Audio(silentWavDataUrl());
    audio.loop = true;
    audio.volume = 0.0001; // 不静音，确保媒体会话被激活
    audio.autoplay = true;
    keepAliveAudio = audio;
    void audio
      .play()
      .catch(() => {
        // 自动播放被拦截时，下一次用户手势再重试。
        keepAliveActive = false;
        keepAliveAudio = null;
      });
  } catch {
    keepAliveActive = false;
    keepAliveAudio = null;
  }
}

export function stopSpeakerChannel(): void {
  keepAliveActive = false;
  if (keepAliveAudio) {
    keepAliveAudio.pause();
    keepAliveAudio = null;
  }
}

export function registerSpeakerMediaButtonListener(onWake: () => void): () => void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
    return () => {};
  }

  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: 'LumiDesk 智能助手',
      artist: 'DeepSeek 语音',
      album: '桌面陪伴',
    });
  } catch {
    // 某些浏览器不支持 MediaMetadata，忽略即可。
  }

  const actions: MediaSessionAction[] = [
    'play',
    'pause',
    'nexttrack',
    'previoustrack',
    'seekbackward',
    'seekforward',
    'stop',
  ];
  actions.forEach((action) => {
    try {
      navigator.mediaSession.setActionHandler(action, () => {
        onWake();
      });
    } catch {
      // Unsupported action
    }
  });

  return () => {
    actions.forEach((action) => {
      try {
        navigator.mediaSession.setActionHandler(action, null);
      } catch {
        // ignore
      }
    });
  };
}
