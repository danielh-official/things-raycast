/** Things packs reminderTime as hour<<26 | minute<<20 (things.py / things-cli). */
export function decodeReminderMinutes(reminderTime: number | null | undefined): number | null {
  if (reminderTime == null || reminderTime === 0) return null;
  const hour = (reminderTime >> 26) & 31;
  const minute = (reminderTime >> 20) & 63;
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

export type ReminderPeriod = 'morning' | 'afternoon' | 'evening' | 'night';

export const REMINDER_PERIOD_ORDER: ReminderPeriod[] = ['morning', 'afternoon', 'evening', 'night'];

export const REMINDER_PERIOD_TITLES: Record<ReminderPeriod, string> = {
  morning: 'Morning (12 am – 11:59 am)',
  afternoon: 'Afternoon (12 pm – 3:59 pm)',
  evening: 'Evening (4:00 pm – 7:59 pm)',
  night: 'Night (8:00 pm – 11:59 pm)',
};

/** Bucket a minutes-from-midnight value into the four reminder periods. */
export function reminderPeriod(minutes: number): ReminderPeriod {
  const hour = Math.floor(minutes / 60);
  if (hour < 12) return 'morning';
  if (hour < 16) return 'afternoon';
  if (hour < 20) return 'evening';
  return 'night';
}

export function formatReminderClock(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const suffix = h < 12 ? 'am' : 'pm';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}
