import assert from 'node:assert/strict';
import test from 'node:test';
import { getMessageDayLabel, isSameDay } from '../src/utils/messageTime.ts';

test('day labels show Today, Yesterday, then a date', () => {
  const now = new Date(2026, 11, 13, 15, 30);

  assert.equal(getMessageDayLabel('2026-12-13T09:00:00', now), 'Today');
  assert.equal(getMessageDayLabel('2026-12-12T09:00:00', now), 'Yesterday');
  assert.match(getMessageDayLabel('2026-12-09T09:00:00', now), /\w+/);
  assert.match(getMessageDayLabel('2026-01-05T09:00:00', now), /\d/);

  assert.equal(getMessageDayLabel('not a date', now), '');
  assert.equal(isSameDay(new Date(2026, 11, 13, 1), new Date(2026, 11, 13, 23)), true);
  assert.equal(isSameDay(new Date(2026, 11, 13), new Date(2026, 11, 14)), false);
});
