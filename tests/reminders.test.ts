import { describe, expect, it } from 'vitest';
import {
  decodeReminderMinutes,
  formatReminderClock,
  reminderPeriod,
} from '../personal/src/db/reminder';

describe('decodeReminderMinutes', () => {
  it('decodes hour<<26 | minute<<20 (12:34 → 840957952)', () => {
    // From things.py docs: ISO 12:34 ↔ Things time 840957952
    expect(decodeReminderMinutes(840957952)).toBe(12 * 60 + 34);
  });

  it('treats null/0 as no reminder', () => {
    expect(decodeReminderMinutes(null)).toBeNull();
    expect(decodeReminderMinutes(0)).toBeNull();
  });
});

describe('reminderPeriod', () => {
  it('buckets hours into morning/afternoon/evening/night', () => {
    expect(reminderPeriod(0)).toBe('morning'); // 12:00 am
    expect(reminderPeriod(11 * 60 + 59)).toBe('morning');
    expect(reminderPeriod(12 * 60)).toBe('afternoon');
    expect(reminderPeriod(15 * 60 + 59)).toBe('afternoon');
    expect(reminderPeriod(16 * 60)).toBe('evening');
    expect(reminderPeriod(19 * 60 + 59)).toBe('evening');
    expect(reminderPeriod(20 * 60)).toBe('night');
    expect(reminderPeriod(23 * 60 + 59)).toBe('night');
  });
});

describe('formatReminderClock', () => {
  it('formats 12-hour clock', () => {
    expect(formatReminderClock(0)).toBe('12:00 am');
    expect(formatReminderClock(12 * 60 + 34)).toBe('12:34 pm');
    expect(formatReminderClock(16 * 60)).toBe('4:00 pm');
  });
});
