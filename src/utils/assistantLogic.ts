import type {
  AvatarEmotion,
  ChatMessage,
  DeepSeekVoiceId,
  ReminderItem,
  SpeakerState,
} from '../types/assistant';

export const EMOTION_OPTIONS: Array<{
  id: AvatarEmotion;
  label: string;
  actionHint: string;
}> = [
  { id: 'idle', label: '平静待机', actionHint: '轻柔呼吸与眨眼' },
  { id: 'daydream', label: '发呆放空', actionHint: '眼神飘忽与梦幻云朵' },
  { id: 'bored', label: '无聊', actionHint: '耷拉眼皮与轻轻叹气' },
  { id: 'listening', label: '专注倾听', actionHint: '竖耳点头并展开声波环' },
  { id: 'thinking', label: '思考检索', actionHint: '仰头思索与光点流转' },
  { id: 'busy', label: '忙碌', actionHint: '飞速运转与资料查阅' },
  { id: 'alert', label: '日程提醒', actionHint: '轻晃提示与铃声波纹' },
  { id: 'happy', label: '高兴', actionHint: '弯眼微笑与轻快跃动' },
  { id: 'affectionate', label: '温柔撒娇', actionHint: '暖颊微醺与心形微光' },
  { id: 'shy', label: '害羞', actionHint: '躲闪垂眼与双颊泛红' },
  { id: 'sad', label: '难过', actionHint: '垂眼噙泪与低落轻晃' },
  { id: 'angry', label: '生气', actionHint: '皱眉瞪眼与怒气微抖' },
  { id: 'surprised', label: '惊讶', actionHint: '瞪圆双眼与后仰一颤' },
  { id: 'worried', label: '担心', actionHint: '蹙眉凝视与冷汗微滴' },
  { id: 'sleepy', label: '困倦', actionHint: '眯眼打盹与渐缓呼吸' },
  { id: 'proud', label: '得意', actionHint: '扬眉挺胸与自信微笑' },
  { id: 'curious', label: '好奇', actionHint: '挑眉侧头与探问光点' },
];

export const DEEPSEEK_VOICE_OPTIONS: Array<{
  id: DeepSeekVoiceId;
  label: string;
  tone: string;
}> = [
  { id: 'stella', label: 'stella · 海星', tone: '清澈温和女声' },
  { id: 'tide', label: 'tide · 暗潮', tone: '沉稳自然男声' },
];

export const QUICK_PROMPTS: string[] = [
  '帮我定一个今天 16:30 喝水拉伸的提醒',
  '总结一下我今天下午还有哪些待办提醒？',
  '工作有点累了，给我一点温和的鼓励吧',
];

export const AFFECTION_REPLIES: string[] = [
  '收到你的摸头啦，感觉充满电了！今天也要按时喝水休息哦。',
  '嘿嘿，有你在桌面陪着真好，接下来的事我们一起轻松搞定。',
  '轻轻回应你一下！如果累了，随时按一下音箱按键和我聊聊天。',
];

export const INITIAL_SPEAKER_STATE: SpeakerState = {
  deviceName: '系统默认输出',
  batteryPercent: null,
  status: 'connected',
  volume: 68,
  lastTriggerAt: null,
  isRealBluetooth: false,
};

export const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'm1',
    role: 'assistant',
    content:
      '下午好，语音输出已就绪。点击麦克风或直接输入问题，我随时听你差遣；也可以在「蓝牙与语音」里把播报切到蓝牙音箱。',
    timestamp: '14:12',
    emotion: 'happy',
  },
  {
    id: 'm2',
    role: 'user',
    content: '帮我记一下 15:30 要和产品团队同步新版桌面助手的界面定稿。',
    timestamp: '14:15',
    viaVoice: true,
  },
  {
    id: 'm3',
    role: 'assistant',
    content: '好的，已经为你添加今天 15:30 的重要提醒：「与产品团队同步界面定稿」。到点我会通过音箱轻声提示你。',
    timestamp: '14:15',
    emotion: 'affectionate',
  },
];

export const INITIAL_REMINDERS: ReminderItem[] = [
  {
    id: 'r1',
    title: '与产品团队同步界面定稿',
    time: '15:30',
    category: '会议',
    completed: false,
    urgent: true,
  },
  {
    id: 'r2',
    title: '蓝牙音箱固件电量检查',
    time: '17:00',
    category: '设备',
    completed: false,
  },
  {
    id: 'r3',
    title: '午后站立拉伸 5 分钟',
    time: '14:00',
    category: '健康',
    completed: true,
  },
  {
    id: 'r4',
    title: '整理明日设计评审清单',
    time: '19:30',
    category: '待办',
    completed: false,
  },
];

export function formatClockTime(date: Date = new Date()): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function triggerSpeakerAction(
  current: SpeakerState,
  now: Date = new Date()
): { nextSpeaker: SpeakerState; nextEmotion: AvatarEmotion } {
  if (current.status === 'disconnected' || current.status === 'connected') {
    return {
      nextSpeaker: {
        ...current,
        status: 'triggered',
        lastTriggerAt: formatClockTime(now),
      },
      nextEmotion: 'listening',
    };
  }

  return {
    nextSpeaker: {
      ...current,
      status: 'connected',
    },
    nextEmotion: 'idle',
  };
}

export function toggleSpeakerConnection(current: SpeakerState): {
  nextSpeaker: SpeakerState;
  nextEmotion: AvatarEmotion;
} {
  if (current.status === 'disconnected') {
    return {
      nextSpeaker: {
        ...current,
        status: 'connected',
      },
      nextEmotion: 'happy',
    };
  }
  return {
    nextSpeaker: {
      ...current,
      status: 'disconnected',
    },
    nextEmotion: 'idle',
  };
}

export function sortReminders(reminders: ReminderItem[]): ReminderItem[] {
  return [...reminders].sort((a, b) => {
    if (a.completed !== b.completed) {
      return a.completed ? 1 : -1;
    }
    return a.time.localeCompare(b.time);
  });
}

export function filterReminders(
  reminders: ReminderItem[],
  filter: 'all' | 'pending' | 'done'
): ReminderItem[] {
  const sorted = sortReminders(reminders);
  if (filter === 'pending') return sorted.filter((r) => !r.completed);
  if (filter === 'done') return sorted.filter((r) => r.completed);
  return sorted;
}

export function findDueReminders(
  reminders: ReminderItem[],
  currentClock: string,
  alreadyFiredIds: Set<string>
): ReminderItem[] {
  return reminders.filter(
    (r) => !r.completed && r.time === currentClock && !alreadyFiredIds.has(r.id)
  );
}

export function createReminderItem(
  title: string,
  time: string,
  category = '日程'
): ReminderItem | null {
  const cleanTitle = title.trim();
  if (!cleanTitle) return null;
  const normalizedTime = /^\d{1,2}:\d{2}$/.test(time.trim())
    ? time.trim().padStart(5, '0')
    : '18:00';
  return {
    id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: cleanTitle,
    time: normalizedTime,
    category: category.trim() || '日程',
    completed: false,
  };
}

export function sanitizeTextForSpeech(text: string): string {
  return text
    .replace(/[*_`#[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isValidEmotion(value: string): value is AvatarEmotion {
  return EMOTION_OPTIONS.some((item) => item.id === value);
}

export function pickAffectionateReply(turnIndex: number): string {
  return AFFECTION_REPLIES[Math.abs(turnIndex) % AFFECTION_REPLIES.length];
}

/** 待机时轮换的表情族：以「平静待机」为主，间或穿插发呆、无聊、困倦。 */
export const IDLE_EMOTION_CYCLE: AvatarEmotion[] = [
  'idle',
  'daydream',
  'idle',
  'bored',
  'idle',
  'sleepy',
];

export function isIdleEmotion(emotion: AvatarEmotion): boolean {
  return IDLE_EMOTION_CYCLE.includes(emotion);
}

export function nextIdleEmotion(index: number): AvatarEmotion {
  return IDLE_EMOTION_CYCLE[index % IDLE_EMOTION_CYCLE.length];
}

/** 判断用户消息是否像「查资料/联网检索」类请求，命中时待机等待阶段改用「忙碌」表情。 */
const LOOKUP_REQUEST_PATTERN =
  /查|搜|搜索|查询|检索|查找|资料|百科|资讯|新闻|天气|汇率|股价|行情|实时|最新|帮我找|帮我查|帮我搜/;

export function looksLikeLookupRequest(text: string): boolean {
  return LOOKUP_REQUEST_PATTERN.test(text);
}
