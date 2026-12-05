import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createReminderItem,
  filterReminders,
  findDueReminders,
  INITIAL_REMINDERS,
  INITIAL_SPEAKER_STATE,
  isIdleEmotion,
  looksLikeLookupRequest,
  nextIdleEmotion,
  pickAffectionateReply,
  sanitizeTextForSpeech,
  sortReminders,
  toggleSpeakerConnection,
  triggerSpeakerAction,
} from './assistantLogic';

test('speaker trigger connects if disconnected and enters listening emotion', () => {
  const disconnected = { ...INITIAL_SPEAKER_STATE, status: 'disconnected' as const };
  const fixedDate = new Date(2026, 11, 4, 15, 5);
  const result = triggerSpeakerAction(disconnected, fixedDate);
  assert.equal(result.nextSpeaker.status, 'triggered');
  assert.equal(result.nextSpeaker.lastTriggerAt, '15:05');
  assert.equal(result.nextEmotion, 'listening');
});

test('speaker trigger toggles back from triggered to connected idle', () => {
  const triggered = { ...INITIAL_SPEAKER_STATE, status: 'triggered' as const };
  const result = triggerSpeakerAction(triggered);
  assert.equal(result.nextSpeaker.status, 'connected');
  assert.equal(result.nextEmotion, 'idle');
});

test('speaker connection toggle disconnects and reconnects cleanly', () => {
  const res1 = toggleSpeakerConnection(INITIAL_SPEAKER_STATE);
  assert.equal(res1.nextSpeaker.status, 'disconnected');
  const res2 = toggleSpeakerConnection(res1.nextSpeaker);
  assert.equal(res2.nextSpeaker.status, 'connected');
  assert.equal(res2.nextEmotion, 'happy');
});

test('createReminderItem rejects blank titles and normalizes single-digit hours', () => {
  assert.equal(createReminderItem('   ', '15:00'), null);
  const valid = createReminderItem('取快递', '9:30', '生活');
  assert.ok(valid);
  assert.equal(valid.title, '取快递');
  assert.equal(valid.time, '09:30');
  assert.equal(valid.completed, false);
});

test('sortReminders places incomplete items first sorted by time', () => {
  const sorted = sortReminders(INITIAL_REMINDERS);
  assert.equal(sorted[sorted.length - 1].completed, true);
  assert.equal(sorted[0].time <= sorted[1].time, true);
});

test('filterReminders separates pending and completed items', () => {
  const pending = filterReminders(INITIAL_REMINDERS, 'pending');
  const done = filterReminders(INITIAL_REMINDERS, 'done');
  assert.equal(pending.every((r) => !r.completed), true);
  assert.equal(done.every((r) => r.completed), true);
});

test('findDueReminders returns only uncompleted unfired reminders at matching clock time', () => {
  const fired = new Set<string>(['r2']);
  const dueAt1530 = findDueReminders(INITIAL_REMINDERS, '15:30', fired);
  assert.equal(dueAt1530.length, 1);
  assert.equal(dueAt1530[0].id, 'r1');

  const dueAt1700 = findDueReminders(INITIAL_REMINDERS, '17:00', fired);
  assert.equal(dueAt1700.length, 0);

  const dueAt1400 = findDueReminders(INITIAL_REMINDERS, '14:00', fired);
  assert.equal(dueAt1400.length, 0);
});

test('sanitizeTextForSpeech strips markdown symbols cleanly', () => {
  const cleaned = sanitizeTextForSpeech('好的！**15:30** 已添加 `喝水提醒`。');
  assert.equal(cleaned, '好的！ 15:30 已添加 喝水提醒 。');
});

test('pickAffectionateReply cycles deterministically', () => {
  assert.ok(pickAffectionateReply(0).length > 5);
  assert.equal(pickAffectionateReply(0), pickAffectionateReply(3));
});

test('idle emotion helpers recognize idle family and cycle variants', () => {
  assert.equal(isIdleEmotion('idle'), true);
  assert.equal(isIdleEmotion('daydream'), true);
  assert.equal(isIdleEmotion('bored'), true);
  assert.equal(isIdleEmotion('sleepy'), true);
  assert.equal(isIdleEmotion('happy'), false);
  assert.equal(isIdleEmotion('thinking'), false);
  assert.equal(isIdleEmotion('busy'), false);

  assert.equal(nextIdleEmotion(0), 'idle');
  assert.equal(nextIdleEmotion(1), 'daydream');
  assert.equal(nextIdleEmotion(3), 'bored');
  assert.equal(nextIdleEmotion(6), 'idle');
});

test('looksLikeLookupRequest detects search/query intent', () => {
  assert.equal(looksLikeLookupRequest('帮我查一下明天上海的天气'), true);
  assert.equal(looksLikeLookupRequest('搜索一下最新的汇率'), true);
  assert.equal(looksLikeLookupRequest('提醒我下午三点喝水'), false);
  assert.equal(looksLikeLookupRequest('给我一点鼓励吧'), false);
});
