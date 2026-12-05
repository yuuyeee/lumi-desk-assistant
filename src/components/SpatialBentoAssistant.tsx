import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BellRing,
  Bluetooth,
  BluetoothOff,
  Check,
  Heart,
  Mic,
  MicOff,
  Plus,
  Radio,
  Send,
  SlidersHorizontal,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AvatarEmotion,
  ChatMessage,
  DeepSeekVoiceId,
  MicPhase,
  ReminderItem,
  SpeakerState,
} from '../types/assistant';
import {
  DEEPSEEK_VOICE_OPTIONS,
  EMOTION_OPTIONS,
  filterReminders,
  QUICK_PROMPTS,
} from '../utils/assistantLogic';
import { VirtualAvatar } from './VirtualAvatar';

interface SpatialBentoAssistantProps {
  emotion: AvatarEmotion;
  onSelectEmotion: (emotion: AvatarEmotion) => void;
  onPatAvatar: () => void;
  speaker: SpeakerState;
  onToggleSpeakerConnect: () => void;
  onSpeakerButtonTrigger: () => void;
  callActive: boolean;
  onVolumeChange: (volume: number) => void;
  onOpenSettings: () => void;
  messages: ChatMessage[];
  reminders: ReminderItem[];
  onToggleReminder: (id: string) => void;
  onAddReminder: (title: string, time: string, category?: string) => void;
  onDeleteReminder: (id: string) => void;
  onTestReminderAlert: (reminder: ReminderItem) => void;
  inputValue: string;
  onInputChange: (val: string) => void;
  onSendMessage: (text?: string, viaVoice?: boolean) => void;
  isSending: boolean;
  isSpeaking: boolean;
  ttsEnabled: boolean;
  voiceId: DeepSeekVoiceId;
  onToggleTts: () => void;
  onSpeakMessage: (text: string) => void;
  micPhase: MicPhase;
  onToggleMic: () => void;
  audioOutputLabel: string;
  apiError: string | null;
  activeReminderBanner: ReminderItem | null;
  onDismissReminderBanner: () => void;
}

export function SpatialBentoAssistant({
  emotion,
  onSelectEmotion,
  onPatAvatar,
  speaker,
  onToggleSpeakerConnect,
  onSpeakerButtonTrigger,
  callActive,
  onVolumeChange,
  onOpenSettings,
  messages,
  reminders,
  onToggleReminder,
  onAddReminder,
  onDeleteReminder,
  onTestReminderAlert,
  inputValue,
  onInputChange,
  onSendMessage,
  isSending,
  isSpeaking,
  ttsEnabled,
  voiceId,
  onToggleTts,
  onSpeakMessage,
  micPhase,
  onToggleMic,
  audioOutputLabel,
  apiError,
  activeReminderBanner,
  onDismissReminderBanner,
}: SpatialBentoAssistantProps) {
  const [remTitle, setRemTitle] = useState('');
  const [remTime, setRemTime] = useState('16:30');
  const [remCategory, setRemCategory] = useState('日程');
  const [remFilter, setRemFilter] = useState<'all' | 'pending' | 'done'>('all');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const visibleReminders = filterReminders(reminders, remFilter);
  const pendingCount = reminders.filter((r) => !r.completed).length;
  const isRecording = micPhase === 'recording';
  const micBusy = micPhase === 'starting' || micPhase === 'transcribing';
  const currentVoice = DEEPSEEK_VOICE_OPTIONS.find((v) => v.id === voiceId) ?? DEEPSEEK_VOICE_OPTIONS[0];

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const handleSubmitChat = (e: FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isSending) return;
    onSendMessage(inputValue, false);
  };

  const handleAddRem = (e: FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    onAddReminder(remTitle, remTime, remCategory);
    setRemTitle('');
  };

  const currentEmotionMeta = EMOTION_OPTIONS.find((e) => e.id === emotion);

  return (
    <div className="min-h-[calc(100vh-4.25rem)] bg-gradient-to-br from-[#E4ECF5] via-[#EEF3F8] to-[#DCE6F2] text-[#0F172A] relative overflow-hidden">
      {/* Subtle architectural grid backdrop */}
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-40 pointer-events-none"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(15, 23, 42, 0.12) 1px, transparent 0)',
          backgroundSize: '28px 28px',
        }}
      />

      <div className="relative max-w-[1400px] mx-auto px-6 py-5 flex flex-col gap-4">
        {/* Live Due Reminder Notification Banner */}
        {activeReminderBanner && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 rounded-2xl bg-white/90 backdrop-blur-xl border border-[#BFDBFE] shadow-sm"
          >
            <div className="flex items-center gap-3 min-w-0">
              <BellRing className="w-4 h-4 text-[#2563EB] shrink-0" />
              <span className="text-sm font-medium text-[#0F172A] truncate">
                定时提醒到点：<span className="font-mono-tabular text-[#2563EB]">{activeReminderBanner.time}</span> · {activeReminderBanner.title}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onToggleReminder(activeReminderBanner.id);
                  onDismissReminderBanner();
                }}
                className="px-3 py-1.5 text-xs font-medium bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] whitespace-nowrap"
              >
                标记已完成
              </button>
              <button
                type="button"
                onClick={onDismissReminderBanner}
                className="px-3 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F1F5F9] rounded-lg whitespace-nowrap"
              >
                稍后提示
              </button>
            </div>
          </div>
        )}

        {/* Layout 5 Bento 3-Column Grid with Style 3 Frosted Glass Surfaces */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Column: Top Bluetooth Speaker Card + Bottom Reminders Card */}
          <div className="lg:col-span-4 flex flex-col gap-5">
            {/* Bento Tile 1: Bluetooth Speaker Hub */}
            <section className="bg-white/80 backdrop-blur-xl border border-white/90 rounded-3xl p-6 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-[#64748B]">
                    {speaker.isRealBluetooth ? '已配对 BLE 设备' : '音频输出'}
                  </p>
                  <h2 className="font-geometric text-base font-semibold text-[#0F172A] mt-0.5 truncate">
                    {audioOutputLabel}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onToggleSpeakerConnect}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    speaker.status === 'disconnected'
                      ? 'bg-[#F8FAFC] border-[#CBD5E1] text-[#64748B]'
                      : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]'
                  }`}
                >
                  {speaker.status === 'disconnected'
                    ? '已停用'
                    : speaker.batteryPercent !== null
                      ? `已启用 · ${speaker.batteryPercent}%`
                      : '已启用'}
                </button>
              </div>

              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={onSpeakerButtonTrigger}
                  className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-medium transition-colors whitespace-nowrap ${
                    callActive
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-[#0F172A] text-white hover:bg-[#1E293B]'
                  }`}
                >
                  <Radio className="w-4 h-4" />
                  <span>{callActive ? '通话中 · 点击挂断' : '音箱键进入通话'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleTts}
                  aria-label={ttsEnabled ? '静音语音播报' : '开启语音播报'}
                  className="p-2.5 rounded-2xl bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0] transition-colors shrink-0"
                >
                  {ttsEnabled ? (
                    <Volume2 className="w-4 h-4 text-[#2563EB]" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-[#64748B]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onOpenSettings}
                  aria-label="打开蓝牙与语音设置"
                  className="p-2.5 rounded-2xl bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0] transition-colors shrink-0"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-3.5 flex items-center gap-3 text-xs text-[#64748B]">
                {speaker.status === 'disconnected' ? (
                  <BluetoothOff className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Bluetooth className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                )}
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={speaker.volume}
                  onChange={(e) => onVolumeChange(Number(e.target.value))}
                  aria-label="音箱音量"
                  className="flex-1 accent-[#2563EB] cursor-pointer"
                />
                <span className="font-mono-tabular w-9 text-right">{speaker.volume}%</span>
              </div>

              <div className="mt-3 pt-3 border-t border-[#E2E8F0]/80 flex items-center justify-between text-[11px] text-[#64748B]">
                <span>
                  语音引擎：DeepSeek 云端 · {currentVoice.label}
                </span>
                <span className="font-mono-tabular">
                  最近唤醒：{speaker.lastTriggerAt ?? '--:--'}
                </span>
              </div>
            </section>

            {/* Bento Tile 2: Scheduled Reminders */}
            <section className="flex-1 bg-white/80 backdrop-blur-xl border border-white/90 rounded-3xl p-6 shadow-sm flex flex-col">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
                <div className="flex items-center gap-2">
                  <BellRing className="w-4 h-4 text-[#2563EB]" />
                  <h2 className="font-geometric text-base font-semibold text-[#0F172A]">
                    定时提醒事项
                  </h2>
                </div>
                <span className="text-xs font-mono-tabular text-[#2563EB]">
                  {pendingCount} 项待办
                </span>
              </div>

              {/* Filter Tabs */}
              <div className="mt-3 flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-xl">
                {(
                  [
                    { id: 'all', label: '全部' },
                    { id: 'pending', label: '待办' },
                    { id: 'done', label: '已完成' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRemFilter(tab.id)}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      remFilter === tab.id
                        ? 'bg-white text-[#0F172A] shadow-sm'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Quick Add Form */}
              <form onSubmit={handleAddRem} className="mt-3 flex items-center gap-1.5">
                <input
                  type="time"
                  value={remTime}
                  onChange={(e) => setRemTime(e.target.value)}
                  aria-label="提醒时间"
                  className="px-2 py-1.5 text-xs font-mono-tabular bg-white border border-[#CBD5E1] rounded-xl"
                />
                <select
                  value={remCategory}
                  onChange={(e) => setRemCategory(e.target.value)}
                  aria-label="提醒分类"
                  className="px-2 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-xl text-[#334155]"
                >
                  <option value="日程">日程</option>
                  <option value="会议">会议</option>
                  <option value="健康">健康</option>
                  <option value="生活">生活</option>
                </select>
                <input
                  type="text"
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                  placeholder="新建提醒..."
                  aria-label="新建提醒事项"
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-xl focus:outline-none focus:border-[#2563EB]"
                />
                <button
                  type="submit"
                  aria-label="添加提醒"
                  className="p-1.5 bg-[#2563EB] text-white rounded-xl hover:bg-[#1D4ED8] shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </form>

              {/* Reminder Rows */}
              {visibleReminders.length === 0 ? (
                <div className="flex-1 flex items-center justify-center py-8 text-xs text-[#64748B]">
                  当前分类下暂无提醒事项
                </div>
              ) : (
                <ul className="mt-3 space-y-2 flex-1 overflow-y-auto max-h-[250px] pr-0.5">
                  {visibleReminders.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => onToggleReminder(item.id)}
                          aria-label={`标记完成 ${item.title}`}
                          className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            item.completed
                              ? 'bg-[#2563EB] border-[#2563EB] text-white'
                              : 'bg-white border-[#94A3B8] hover:border-[#2563EB]'
                          }`}
                        >
                          {item.completed && <Check className="w-3 h-3" />}
                        </button>
                        <span className="text-xs font-mono-tabular text-[#2563EB] shrink-0">
                          {item.time}
                        </span>
                        <span
                          className={`text-xs truncate ${
                            item.completed ? 'line-through text-[#94A3B8]' : 'text-[#0F172A]'
                          }`}
                        >
                          {item.title}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {!item.completed && (
                          <button
                            type="button"
                            onClick={() => onTestReminderAlert(item)}
                            aria-label={`测试提醒播报 ${item.title}`}
                            title="立即测试到点语音提醒"
                            className="p-1 text-[#64748B] hover:text-[#2563EB] transition-colors"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteReminder(item.id)}
                          aria-label={`删除提醒 ${item.title}`}
                          className="p-1 text-[#94A3B8] hover:text-[#DC2626] transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Center Column: Virtual Companion Stage (Bento Tile 3) */}
          <section className="lg:col-span-4 bg-white/75 backdrop-blur-xl border border-white/90 rounded-3xl p-6 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs text-[#64748B]">桌面悬浮情感伴侣</p>
                <h1 className="font-geometric text-xl font-semibold text-[#0F172A] mt-0.5">
                  Lumi 智能桌宠
                </h1>
              </div>
              <button
                type="button"
                onClick={onPatAvatar}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] hover:bg-[#DBEAFE] transition-colors whitespace-nowrap shrink-0"
              >
                <Heart className="w-3.5 h-3.5" />
                <span>摸摸头</span>
              </button>
            </div>

            {/* Inner Glass Avatar Stage */}
            <div className="my-4 flex-1 rounded-2xl bg-[#F1F5F9]/80 border border-[#E2E8F0] p-5 flex flex-col items-center justify-center">
              <button
                type="button"
                onClick={onPatAvatar}
                aria-label="点击与虚拟形象情感互动"
                className="rounded-3xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                <VirtualAvatar
                  emotion={emotion}
                  variant="spatial"
                  isSpeaking={isSpeaking}
                  size="lg"
                />
              </button>

              <p className="mt-3 text-sm font-semibold text-[#0F172A]">
                {currentEmotionMeta?.label ?? '平静待机'}
              </p>
              <p className="text-xs text-[#64748B] mt-0.5 text-center">
                {isSpeaking
                  ? '正在通过所选音频输出设备朗读回复'
                  : micPhase === 'recording'
                    ? '正在录音，再次点击麦克风结束并交给 DeepSeek 识别'
                    : micPhase === 'starting'
                      ? '正在启动麦克风...'
                      : micPhase === 'transcribing'
                        ? 'DeepSeek 云端正在识别你的语音...'
                        : callActive
                          ? '通话保持中，正在聆听你的下一句'
                          : currentEmotionMeta?.actionHint}
              </p>

              {/* Live Acoustic Bars */}
              <div className="mt-4 h-5 flex items-end justify-center gap-1" aria-hidden="true">
                {[0.35, 0.75, 0.5, 0.95, 0.65, 1, 0.55, 0.8, 0.4].map((h, idx) => (
                  <span
                    key={idx}
                    className={`w-1 rounded-full transition-colors ${
                      isSpeaking || isRecording
                        ? 'bg-[#2563EB] animate-eq-bar'
                        : 'bg-[#CBD5E1]'
                    }`}
                    style={{
                      height: `${Math.round(h * 100)}%`,
                      animationDelay: `${idx * 0.07}s`,
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Emotion & Gesture Buttons */}
            <div>
              <p className="text-xs text-[#64748B] mb-2">切换表情与动作状态</p>
              <div className="grid grid-cols-3 gap-2">
                {EMOTION_OPTIONS.map((item) => {
                  const active = emotion === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectEmotion(item.id)}
                      className={`px-2.5 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#2563EB] text-white border-[#2563EB]'
                          : 'bg-white/85 text-[#334155] border-[#E2E8F0] hover:bg-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Right Column: Natural Dialogue & Q&A Journal (Bento Tile 4) */}
          <section className="lg:col-span-4 bg-white/80 backdrop-blur-xl border border-white/90 rounded-3xl p-6 shadow-sm flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <h2 className="font-geometric text-base font-semibold text-[#0F172A]">
                自然语音与问答对话
              </h2>
              <span className="text-xs font-mono-tabular text-[#64748B]">
                {messages.length} 条记录
              </span>
            </div>

            <div className="my-4 flex-1 space-y-3 overflow-y-auto max-h-[380px] pr-1">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`p-3.5 rounded-2xl text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#2563EB] text-white ml-6'
                      : 'bg-[#F8FAFC] text-[#0F172A] border border-[#E2E8F0] mr-3'
                  }`}
                >
                  <p>{msg.content}</p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] opacity-75">
                    <span className="font-mono-tabular flex items-center gap-1.5">
                      {msg.timestamp}
                      {msg.viaVoice ? ' · 语音' : ''}
                      {msg.role === 'assistant' && msg.emotion && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] font-medium">
                          {EMOTION_OPTIONS.find((item) => item.id === msg.emotion)?.label ?? msg.emotion}
                        </span>
                      )}
                    </span>
                    {msg.role === 'assistant' && (
                      <button
                        type="button"
                        onClick={() => onSpeakMessage(msg.content)}
                        className="inline-flex items-center gap-1 text-[#2563EB] hover:underline font-medium"
                      >
                        <Volume2 className="w-3 h-3" />
                        <span>音箱朗读</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {isSending && (
                <p className="text-xs text-[#64748B]">正在连接大模型思考回复...</p>
              )}
              {apiError && (
                <p className="text-xs text-[#B91C1C] bg-[#FEE2E2] border border-[#FECACA] p-3 rounded-xl">
                  {apiError}
                </p>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Quick Prompts */}
            <div className="flex flex-wrap gap-1.5 mb-3">
              {QUICK_PROMPTS.slice(0, 2).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onSendMessage(q, false)}
                  disabled={isSending}
                  className="px-2.5 py-1.5 text-xs bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl text-[#334155] text-left transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>

            {/* Voice + Text Composer */}
            <form onSubmit={handleSubmitChat} className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleMic}
                disabled={micBusy}
                aria-label={isRecording ? '停止录音并识别' : '开始语音识别'}
                className={`p-2.5 rounded-2xl border transition-colors shrink-0 disabled:opacity-60 disabled:cursor-wait ${
                  isRecording
                    ? 'bg-[#EF4444] text-white border-[#EF4444]'
                    : 'bg-white text-[#334155] border-[#CBD5E1] hover:bg-[#F8FAFC]'
                }`}
              >
                {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <input
                type="text"
                value={inputValue}
                onChange={(e) => onInputChange(e.target.value)}
                placeholder="输入问题或语音口述提醒..."
                aria-label="对话输入框"
                className="flex-1 min-w-0 px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-2xl focus:outline-none focus:border-[#2563EB]"
              />
              <button
                type="submit"
                disabled={isSending || !inputValue.trim()}
                aria-label="发送消息"
                className="p-2.5 bg-[#2563EB] text-white rounded-2xl hover:bg-[#1D4ED8] disabled:opacity-45 shrink-0 transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
