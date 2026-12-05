import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DEEPSEEK_BASE_URL = (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '');
const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-flash';

const TTS_VOICES = new Set(['stella', 'tide']);
const DEFAULT_TTS_VOICE = 'stella';
const MAX_TTS_CHARS = 5_000;
const MAX_ASR_BYTES = 8 * 1024 * 1024;
const CHAT_TIMEOUT_MS = 90_000;
const SPEECH_TIMEOUT_MS = 120_000;

const EMOTIONS = [
  'idle',
  'listening',
  'thinking',
  'busy',
  'alert',
  'happy',
  'affectionate',
  'shy',
  'sad',
  'angry',
  'surprised',
  'worried',
  'sleepy',
  'proud',
  'curious',
] as const;

class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function getApiKey(): string {
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    throw new ApiError(
      503,
      '未检测到 DEEPSEEK_API_KEY 环境变量，请在项目根目录 .env 文件中填写 DeepSeek API Key 后重启服务。'
    );
  }
  return apiKey;
}

async function readUpstreamError(response: Response): Promise<string> {
  const raw = await response.text().catch(() => '');
  if (!raw) return '';
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: unknown } | string; message?: unknown };
    if (typeof parsed.error === 'string') return parsed.error;
    if (parsed.error && typeof parsed.error === 'object' && typeof parsed.error.message === 'string') {
      return parsed.error.message;
    }
    if (typeof parsed.message === 'string') return parsed.message;
  } catch {
    // Not JSON, fall through to the raw text.
  }
  return raw.trim().slice(0, 300);
}

function chatFailureMessage(status: number, detail: string): string {
  if (status === 401 || status === 403) {
    return 'DeepSeek API Key 无效或没有权限，请检查 .env 中的 DEEPSEEK_API_KEY。';
  }
  if (status === 402) {
    return 'DeepSeek 账户余额不足，请充值后重试。';
  }
  if (status === 429) {
    return 'DeepSeek 请求过于频繁，请稍等片刻再试。';
  }
  if (status >= 500) {
    return 'DeepSeek 服务繁忙，请稍后重试。';
  }
  return detail ? `DeepSeek 对话请求失败：${detail}` : `DeepSeek 对话请求失败（HTTP ${status}）。`;
}

function speechFailureMessage(kind: 'asr' | 'tts', status: number, detail: string): string {  const label = kind === 'asr' ? '语音识别' : '语音合成';
  if (status === 401 || status === 403) {
    return `DeepSeek ${label}鉴权失败，请检查 .env 中的 DEEPSEEK_API_KEY。`;
  }
  if (status === 402) {
    return `DeepSeek 账户余额不足，暂时无法进行${label}。`;
  }
  if (status === 413) {
    return '录音文件超过 8 MiB 上限，请缩短录音时长后重试。';
  }
  if (status === 429) {
    return `DeepSeek ${label}请求过于频繁，请稍等片刻再试。`;
  }
  if (status === 503 || status === 504) {
    return `DeepSeek ${label}服务繁忙或超时，请稍后重试。`;
  }
  if (status === 408) {
    return '录音上传超时，请检查网络后重试。';
  }
  if (status === 400 && kind === 'tts') {
    return detail.includes('Content Exists Risk')
      ? '这段文字未通过 DeepSeek 内容审核，无法合成语音。'
      : 'DeepSeek 语音合成拒绝了该文本，请调整后重试。';
  }
  if (status === 400 && kind === 'asr') {
    return '录音格式不受支持，请重新录制后重试。';
  }
  return detail ? `DeepSeek ${label}失败：${detail}` : `DeepSeek ${label}失败（HTTP ${status}）。`;
}

const SEARCH_TIMEOUT_MS = 12_000;
const SEARCH_MAX_RESULTS = 5;

interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
}

/** 剥离 HTML 标签并解码常见实体，把片段整理成单行纯文本。 */
function decodeHtmlEntities(text: string): string {
  return text
    .replace(/<[^>]*>/g, '')
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&ensp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** Bing 有时返回跳转链接（…/ck/a?...&u=a1<base64>），这里还原真实地址。 */
function resolveResultUrl(href: string): string {
  const encoded = href.match(/[?&]u=a1([^&]+)/)?.[1];
  if (encoded) {
    try {
      const decoded = Buffer.from(encoded, 'base64url').toString('utf8');
      if (decoded.startsWith('http')) return decoded;
    } catch {
      // 解码失败时退回原始链接。
    }
  }
  return href;
}

/**
 * 用 Bing 做一次网页搜索，返回标题、地址与摘要列表。
 * 失败时抛 ApiError；调用方决定是否降级为不联网回答。
 */
async function searchWeb(query: string): Promise<WebSearchResult[]> {
  const url = `https://www.bing.com/search?q=${encodeURIComponent(query)}&setlang=zh-hans&mkt=zh-CN`;
  const response = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
    },
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new ApiError(502, `联网搜索请求失败（HTTP ${response.status}），请稍后重试。`);
  }

  const html = await response.text();
  const results: WebSearchResult[] = [];
  for (const block of html.split('<li class="b_algo"').slice(1)) {
    const titleMatch = block.match(/<h2[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!titleMatch) continue;
    const url = resolveResultUrl(titleMatch[1]);
    const title = decodeHtmlEntities(titleMatch[2]);
    if (!title) continue;
    const snippetMatch = block.match(/<div class="b_caption">[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/);
    const snippet = snippetMatch ? decodeHtmlEntities(snippetMatch[1]).slice(0, 240) : '';
    results.push({ title, url, snippet });
    if (results.length >= SEARCH_MAX_RESULTS) break;
  }
  return results;
}

/** 把搜索结果整理成供模型参考的纯文本。 */
function formatSearchContext(results: WebSearchResult[], query: string): string {
  if (results.length === 0) return '';
  const lines = results.map(
    (r, i) => `${i + 1}. ${r.title}${r.snippet ? ` —— ${r.snippet}` : ''}（${r.url}）`
  );
  return `联网搜索「${query}」到的实时资料，请优先据此回答，不要编造：\n${lines.join('\n')}`;
}

const FETCH_TIMEOUT_MS = 15_000;
const FETCH_MAX_BYTES = 1024 * 1024;
const FETCH_MAX_CHARS = 8_000;

/**
 * 抓取一个网页并提取正文纯文本，供模型读取具体数值（如天气页里的气温）。
 * 自动在 UTF-8 与 GBK 之间选择解码；失败时抛 ApiError。
 */
async function fetchWebPage(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new ApiError(502, `网页抓取失败（HTTP ${response.status}），请稍后重试。`);
  }

  const buffer = new Uint8Array(await response.arrayBuffer());
  if (buffer.length === 0 || buffer.length > FETCH_MAX_BYTES) {
    throw new ApiError(502, '网页内容为空或过大，无法抓取。');
  }

  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  const gbk = new TextDecoder('gbk', { fatal: false }).decode(buffer);
  // 选择中文比例更高、乱码替换符更少的解码结果。
  const score = (s: string): number =>
    (s.match(/[\u4e00-\u9fff]/g)?.length ?? 0) - (s.match(/\ufffd/g)?.length ?? 0) * 5;
  const raw = score(gbk) > score(utf8) ? gbk : utf8;

  const text = decodeHtmlEntities(
    raw
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<head[\s\S]*?<\/head>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  );
  return text.slice(0, FETCH_MAX_CHARS);
}

interface AssistantReminder {
  title?: string;
  time?: string;
  category?: string;
  completed?: boolean;
}

interface AssistantHistoryItem {
  role?: string;
  content?: string;
}

/**
 * 执行一次模型发起的工具调用，返回作为 tool 消息回填给模型的纯文本内容。
 * 每个工具都做失败兜底，绝不因单个工具失败而中断整个对话。
 */
async function executeToolCall(call: ToolCall, fallbackQuery: string): Promise<string> {
  if (call.function.name === 'web_search') {
    let query = fallbackQuery;
    try {
      const args = JSON.parse(call.function.arguments) as { query?: unknown };
      if (typeof args.query === 'string' && args.query.trim()) query = args.query.trim();
    } catch {
      // 参数解析失败时退回用户原话。
    }
    try {
      const results = await searchWeb(query);
      console.log(`[assistant:search] query=${query.slice(0, 40)} results=${results.length}`);
      return formatSearchContext(results, query) || `未搜到「${query}」的相关结果。`;
    } catch (error) {
      console.warn('[assistant:search] failed:', error instanceof Error ? error.message : error);
      return `搜索「${query}」失败，请如实说明当前无法联网获取最新信息，不要编造结果。`;
    }
  }

  if (call.function.name === 'web_fetch') {
    let url = '';
    try {
      const args = JSON.parse(call.function.arguments) as { url?: unknown };
      if (typeof args.url === 'string' && args.url.trim()) url = args.url.trim();
    } catch {
      // 忽略解析失败，下面会给出缺参提示。
    }
    if (!url) return 'web_fetch 缺少有效的 url 参数。';
    try {
      const text = await fetchWebPage(url);
      console.log(`[assistant:fetch] url=${url.slice(0, 60)} chars=${text.length}`);
      return text || '网页内容为空。';
    } catch (error) {
      console.warn('[assistant:fetch] failed:', error instanceof Error ? error.message : error);
      return `抓取「${url}」失败，请尝试其他来源或如实说明无法获取。`;
    }
  }

  return `未知工具调用：${call.function.name}`;
}

interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

interface ChatCompletionMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}

interface WebToolDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: {
      type: 'object';
      properties: Record<string, { type: string; description?: string }>;
      required?: string[];
    };
  };
}

/** 给模型提供的联网搜索工具定义（function calling）。 */
const WEB_SEARCH_TOOL: WebToolDefinition = {
  type: 'function',
  function: {
    name: 'web_search',
    description: '搜索互联网获取实时信息，用于天气、新闻、股价、汇率、百科、最新资讯等需要联网的查询。',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: '用于搜索引擎的精简关键词，例如「北京明天天气」「今日美元兑人民币汇率」。',
        },
      },
      required: ['query'],
    },
  },
};

/** 给模型提供的网页抓取工具定义，用于获取搜索结果里某页面的具体数值。 */
const WEB_FETCH_TOOL: WebToolDefinition = {
  type: 'function',
  function: {
    name: 'web_fetch',
    description: '抓取指定网页并提取正文，用于获取搜索结果摘要里没有的具体内容，例如天气页的具体气温、新闻全文等。',
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: '要抓取的网页完整 URL。' },
      },
      required: ['url'],
    },
  },
};

/** 全部可用工具。 */
const WEB_TOOLS: WebToolDefinition[] = [WEB_SEARCH_TOOL, WEB_FETCH_TOOL];

interface ChatCompletionMessageResult {
  content: string;
  tool_calls: ToolCall[];
}

interface AssistantJson {
  reply?: string;
  emotion?: string;
  newReminder?: { title?: string; time?: string; category?: string } | null;
}

const SYSTEM_PROMPT = [
  '你是 LumiDesk，一位运行在用户电脑桌面并连接蓝牙音箱的智能情感陪伴助手。',
  '请用自然、简洁、有温度的中文回答，适合直接语音朗读：控制在 25-90 字以内，不要使用 Markdown 符号或表情符号。',
  '如果用户明确请求设置或创建定时提醒，请在 newReminder 中提取提醒标题、HH:MM 格式的时间（24 小时制）和简短分类；如果用户没有明确要求新增提醒，newReminder 必须为 null。',
  '你拥有 web_search（联网搜索）和 web_fetch（抓取网页正文）两个工具。当用户询问需要实时信息的问题（天气、新闻、股价、汇率、百科、最新资讯、实时动态等）时，必须先调用工具获取实时资料，再基于资料回答；不要凭记忆编造实时数据。',
  '搜索结果的摘要是缩略信息，可能没有用户要的具体数值。当你发现摘要里缺少答案所需的具体数据（例如天气没给具体气温、汇率没给具体数字、新闻缺关键事实）时，必须继续调用 web_fetch 抓取搜索结果中相关页面的正文，或换更精确的关键词再 web_search 一次，直到拿到能回答用户问题的数据为止；不要在没有具体数据时就回答"没查到"。',
  '你必须严格按固定结构回复一个 json 对象：{"reply":"给用户的中文回复","emotion":"表情标签","newReminder":{...} 或 null}。',
  `emotion 必须从 ${EMOTIONS.join(', ')} 中选择，并且要精确贴合这条回复的情绪基调，而不是随便选：`,
  '- happy=高兴 / affectionate=温柔撒娇 / shy=害羞 / proud=得意 / curious=好奇 / surprised=惊讶',
  '- sad=难过 / worried=担心 / angry=生气 / sleepy=困倦 / alert=提醒或警示',
  '- busy=忙碌（正在查找资料、联网查询或多任务处理）',
  '- 平静闲聊用 idle，用户正在说话或等你倾听用 listening，你在思考/检索时用 thinking，正在查找资料或联网查询时用 busy。',
  '情绪要跟着用户的情绪走：用户难过时回 sad 并安慰，用户生气时先共情、可回 worried 或 sad，被夸奖时回 shy 或 proud，聊到新奇事物回 curious 或 surprised，用户困了回 sleepy，需要提醒时回 alert。',
  '请只输出一个合法的 json 对象，不要输出代码块或任何多余文字。json 格式示例：',
  '{"reply":"好的，今天 16:30 我会提醒你喝水拉伸。","emotion":"happy","newReminder":{"title":"喝水拉伸","time":"16:30","category":"健康"}}',
].join('\n');

function normalizeNewReminder(value: unknown): AssistantJson['newReminder'] {
  if (!value || typeof value !== 'object') return null;
  const raw = value as { title?: unknown; time?: unknown; category?: unknown };
  if (typeof raw.title !== 'string' || !raw.title.trim()) return null;
  const time = typeof raw.time === 'string' && /^\d{1,2}:\d{2}$/.test(raw.time.trim())
    ? raw.time.trim().padStart(5, '0')
    : undefined;
  return {
    title: raw.title.trim().slice(0, 120),
    time,
    category: typeof raw.category === 'string' && raw.category.trim() ? raw.category.trim().slice(0, 20) : undefined,
  };
}

function isValidAssistantResponse(value: AssistantJson | null): value is AssistantJson & { reply: string } {
  return Boolean(value && typeof value.reply === 'string' && value.reply.trim());
}

/**
 * 调用 DeepSeek Chat Completions。
 * 注意：JSON Output 模式下，若模型没有按 json 输出，API 会用空格替换非 JSON 内容，
 * 从而出现「HTTP 200 但 content 只有空格」的情况，调用方需要做空内容兜底。
 */
async function requestChatCompletion(
  apiKey: string,
  messages: ChatCompletionMessage[],
  options: { jsonMode: boolean; temperature?: number; tools?: WebToolDefinition[] }
): Promise<ChatCompletionMessageResult> {
  const response = await fetch(`${DEEPSEEK_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: DEEPSEEK_MODEL,
      messages,
      // 语音陪伴场景需要低延迟，关闭思考模式。
      thinking: { type: 'disabled' },
      ...(options.jsonMode ? { response_format: { type: 'json_object' } } : {}),
      ...(options.tools && options.tools.length > 0 ? { tools: options.tools } : {}),
      temperature: options.temperature ?? 0.8,
      max_tokens: 800,
      stream: false,
    }),
    signal: AbortSignal.timeout(CHAT_TIMEOUT_MS),
  });

  if (!response.ok) {
    const detail = await readUpstreamError(response);
    throw new ApiError(502, chatFailureMessage(response.status, detail));
  }

  const payload = (await response.json()) as {
    choices?: Array<{
      message?: {
        content?: string | null;
        tool_calls?: Array<{
          id?: string;
          type?: string;
          function?: { name?: string; arguments?: string };
        }>;
      };
    }>;
  };
  const message = payload.choices?.[0]?.message;
  const toolCalls: ToolCall[] = (message?.tool_calls ?? [])
    .filter(
      (c): c is ToolCall =>
        typeof c.id === 'string' &&
        c.type === 'function' &&
        typeof c.function?.name === 'string' &&
        typeof c.function?.arguments === 'string'
    );
  return {
    content: message?.content?.trim() ?? '',
    tool_calls: toolCalls,
  };
}

function parseAssistantJson(rawText: string): AssistantJson | null {
  const candidates = [rawText.trim()];
  const start = rawText.indexOf('{');
  const end = rawText.lastIndexOf('}');
  if (start >= 0 && end > start) {
    candidates.push(rawText.slice(start, end + 1));
  }
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const parsed = JSON.parse(candidate) as AssistantJson;
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      // Try the next candidate.
    }
  }
  return null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  // 请求日志（便于验收时排查语音/对话链路）。
  app.use((req, res, next) => {
    const started = Date.now();
    res.on('finish', () => {
      if (req.path.startsWith('/api/')) {
        const t = new Date().toLocaleTimeString('zh-CN', { hour12: false });
        console.log(`[${t}] ${req.method} ${req.path} -> ${res.statusCode} (${Date.now() - started}ms)`);
      }
    });
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      provider: 'deepseek',
      model: DEEPSEEK_MODEL,
      keyConfigured: Boolean(process.env.DEEPSEEK_API_KEY?.trim()),
      speech: {
        asr: { provider: 'deepseek', endpoint: '/v1/tools/asr', mode: 'cloud' },
        tts: {
          provider: 'deepseek',
          endpoint: '/v1/tools/tts',
          mode: 'cloud',
          voices: [...TTS_VOICES],
          defaultVoice: DEFAULT_TTS_VOICE,
        },
      },
    });
  });

  app.post('/api/assistant', async (req, res, next) => {
    try {
      const { message, reminders = [], history = [] } = req.body ?? {};
      if (typeof message !== 'string' || !message.trim()) {
        throw new ApiError(400, '请输入有效的对话内容。');
      }
      console.log(`[assistant:in] ${message.trim().slice(0, 80)}`);

      const apiKey = getApiKey();

      const reminderSummary =
        Array.isArray(reminders) && reminders.length > 0
          ? reminders
              .slice(0, 10)
              .map(
                (r: AssistantReminder) =>
                  `- [${r.completed ? '已完成' : '待办'}] ${r.time ?? ''} ${r.title ?? ''}`
              )
              .join('\n')
          : '暂无待办提醒';

      const recentHistory: ChatCompletionMessage[] = Array.isArray(history)
        ? history
            .slice(-6)
            .filter(
              (m: AssistantHistoryItem) =>
                (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string'
            )
            .map((m: AssistantHistoryItem) => ({
              role: m.role === 'user' ? ('user' as const) : ('assistant' as const),
              content: String(m.content).slice(0, 1_000),
            }))
        : [];

      // 客户端历史中可能已包含本轮用户消息，避免同一条消息重复发送。
      while (
        recentHistory.length > 0 &&
        recentHistory[recentHistory.length - 1].role === 'user' &&
        (recentHistory[recentHistory.length - 1].content ?? '').trim() === message.trim()
      ) {
        recentHistory.pop();
      }

      // 基础消息：system + 历史对话（不含本轮用户消息）。
      const baseMessages: ChatCompletionMessage[] = [
        { role: 'system', content: SYSTEM_PROMPT },
        ...recentHistory,
      ];

      const reminderBlock = `当前待办提醒列表:\n${reminderSummary}`;
      const userLine = `用户最新消息: ${message.trim()}`;

      // 本轮消息：system + 历史 + 用户请求（带工具使用说明）。
      const messages: ChatCompletionMessage[] = [
        ...baseMessages,
        {
          role: 'user',
          content: [
            reminderBlock,
            userLine,
            '你可以使用 web_search（联网搜索）和 web_fetch（抓取网页正文）两个工具。',
            '当用户询问需要实时信息的问题（天气、新闻、股价、汇率、百科、最新资讯、实时动态等）时，先调用工具获取实时资料，再基于资料回答，不要凭记忆编造实时数据；如果不需要联网，直接按系统要求输出 json 对象。',
            '如果搜索结果摘要里缺少答案所需的具体数据（如天气没给具体气温、汇率没给具体数字），必须继续用 web_fetch 抓取相关页面正文，或换更精确关键词再 web_search 一次，不要没有数据就回答「没查到」。',
          ].join('\n\n'),
        },
      ];

      // 多轮工具循环：模型可连续 search → fetch，直到给出最终 JSON 回复。
      const MAX_TOOL_ROUNDS = 4;
      let rawText = '';
      for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
        const resp = await requestChatCompletion(apiKey, messages, {
          jsonMode: false,
          tools: WEB_TOOLS,
          temperature: 0.5,
        });

        if (resp.tool_calls.length === 0) {
          rawText = resp.content;
          break;
        }

        // 回填 assistant 的工具调用，再逐条执行工具并把结果作为 tool 消息追加。
        messages.push({ role: 'assistant', content: resp.content || '', tool_calls: resp.tool_calls });
        for (const call of resp.tool_calls) {
          const toolContent = await executeToolCall(call, message.trim());
          messages.push({ role: 'tool', tool_call_id: call.id, content: toolContent });
        }
      }

      // 循环耗尽仍未拿到答案时，补一轮强制 JSON 输出。
      if (!rawText) {
        messages.push({
          role: 'user',
          content: '请基于上面的资料，严格按系统要求只输出一个 json 对象（reply、emotion、newReminder）。',
        });
        rawText = (await requestChatCompletion(apiKey, messages, { jsonMode: true, temperature: 0.5 })).content;
      }

      let parsed = parseAssistantJson(rawText);

      if (!isValidAssistantResponse(parsed)) {
        // DeepSeek JSON 模式偶尔会用空格替换非 JSON 输出，用更强约束重试一次。
        const retryMessages: ChatCompletionMessage[] = [
          ...messages,
          {
            role: 'user',
            content:
              '注意：上一次回复不是合法 json。必须只输出 json 对象，例如 {"reply":"...","emotion":"happy","newReminder":null}。',
          },
        ];
        rawText = (await requestChatCompletion(apiKey, retryMessages, {
          jsonMode: true,
          temperature: 0.3,
        })).content;
        parsed = parseAssistantJson(rawText);
      }

      if (!rawText) {
        // 最终兜底：关闭 JSON 模式再请求一次，至少保证用户收到自然语言回复。
        const plainMessages: ChatCompletionMessage[] = [
          ...messages,
          { role: 'user', content: '如果无法输出 json，请直接用一句自然、简短的中文回答。' },
        ];
        rawText = (await requestChatCompletion(apiKey, plainMessages, { jsonMode: false })).content;
        parsed = parseAssistantJson(rawText);
      }

      if (!rawText) {
        throw new ApiError(502, 'DeepSeek 返回为空，请稍后重试。');
      }

      if (!isValidAssistantResponse(parsed)) {
        res.json({
          reply: rawText.replace(/```(?:json)?/gi, '').trim().slice(0, 300),
          emotion: 'happy',
          newReminder: null,
        });
        return;
      }

      const emotion =
        typeof parsed.emotion === 'string' && (EMOTIONS as readonly string[]).includes(parsed.emotion)
          ? parsed.emotion
          : 'happy';

      console.log(
        `[assistant:out] emotion=${emotion} reply=${parsed.reply.trim().slice(0, 80)} reminder=${
          parsed.newReminder?.title ?? 'none'
        }`
      );

      res.json({
        reply: parsed.reply.trim(),
        emotion,
        newReminder: normalizeNewReminder(parsed.newReminder) ?? null,
      });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/tts', async (req, res, next) => {
    try {
      const { text, voiceId } = req.body ?? {};
      if (typeof text !== 'string' || !text.trim()) {
        throw new ApiError(400, '缺少需要合成的文本内容。');
      }

      const apiKey = getApiKey();
      const selectedVoice = typeof voiceId === 'string' && TTS_VOICES.has(voiceId) ? voiceId : DEFAULT_TTS_VOICE;

      const response = await fetch(`${DEEPSEEK_BASE_URL}/v1/tools/tts`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text: text.trim().slice(0, MAX_TTS_CHARS),
          voice_id: selectedVoice,
          format: 'wav',
          filter_markdown: true,
        }),
        signal: AbortSignal.timeout(SPEECH_TIMEOUT_MS),
      });

      if (!response.ok) {
        const detail = await readUpstreamError(response);
        throw new ApiError(502, speechFailureMessage('tts', response.status, detail));
      }

      const audio = Buffer.from(await response.arrayBuffer());
      if (audio.length === 0) {
        throw new ApiError(502, 'DeepSeek 语音合成返回了空音频，请稍后重试。');
      }

      const mimeType = response.headers.get('content-type')?.split(';')[0]?.trim() || 'audio/wav';
      console.log(`[tts:out] voice=${selectedVoice} bytes=${audio.length} text=${text.trim().slice(0, 50)}`);
      res.json({
        audioBase64: audio.toString('base64'),
        mimeType,
        voiceId: selectedVoice,
      });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/asr', async (req, res, next) => {
    try {
      const { audioBase64, mimeType } = req.body ?? {};
      if (typeof audioBase64 !== 'string' || !audioBase64.trim()) {
        throw new ApiError(400, '未收到录音数据，请重新录制。');
      }

      const apiKey = getApiKey();
      const audio = Buffer.from(audioBase64, 'base64');
      if (audio.length === 0) {
        throw new ApiError(400, '录音数据为空，请重新录制。');
      }
      if (audio.length > MAX_ASR_BYTES) {
        throw new ApiError(413, '录音文件超过 8 MiB 上限，请缩短录音时长后重试。');
      }

      const extension = typeof mimeType === 'string' && mimeType.includes('ogg') ? 'ogg' : 'wav';
      const form = new FormData();
      form.append(
        'file',
        new Blob([new Uint8Array(audio)], {
          type: typeof mimeType === 'string' && mimeType ? mimeType : 'audio/wav',
        }),
        `speech.${extension}`
      );

      const response = await fetch(`${DEEPSEEK_BASE_URL}/v1/tools/asr`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
        signal: AbortSignal.timeout(SPEECH_TIMEOUT_MS),
      });

      if (!response.ok) {
        const detail = await readUpstreamError(response);
        throw new ApiError(502, speechFailureMessage('asr', response.status, detail));
      }

      const payload = (await response.json()) as { text?: string; duration_ms?: number };
      const text = typeof payload.text === 'string' ? payload.text.trim() : '';
      console.log(`[asr:out] duration=${payload.duration_ms ?? '?'}ms text=${text || '(空)'}`);
      if (!text) {
        throw new ApiError(422, '没有识别到清晰的语音内容，请靠近麦克风再说一次。');
      }

      res.json({ text, durationMs: payload.duration_ms ?? null });
    } catch (error) {
      next(error);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // JSON / 请求体错误与上游错误统一返回中文提示。
  app.use(
    (
      error: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (error instanceof ApiError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      const candidate = error as { type?: string; status?: number; message?: string; name?: string };
      if (candidate?.type === 'entity.too.large' || candidate?.status === 413) {
        res.status(413).json({ error: '请求体过大，录音请控制在 8 MiB 以内。' });
        return;
      }
      if (candidate?.type === 'entity.parse.failed') {
        res.status(400).json({ error: '请求格式不正确。' });
        return;
      }
      if (candidate?.name === 'TimeoutError' || candidate?.name === 'AbortError') {
        res.status(504).json({ error: 'DeepSeek 请求超时，请稍后重试。' });
        return;
      }
      console.error('[server] unexpected error:', error);
      res.status(500).json({
        error: candidate?.message ? `服务端处理失败：${candidate.message}` : '服务端处理失败，请稍后重试。',
      });
    }
  );

  app.listen(PORT, '0.0.0.0', () => {
    const keyReady = Boolean(process.env.DEEPSEEK_API_KEY?.trim());
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
    console.log(
      `DeepSeek: model=${DEEPSEEK_MODEL}, base=${DEEPSEEK_BASE_URL}, apiKey=${keyReady ? '已配置' : '未配置（对话/语音接口会返回配置提示）'}`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
