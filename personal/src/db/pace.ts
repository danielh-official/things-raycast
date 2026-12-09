import { Color } from '@raycast/api';
import dayjs from 'dayjs';

import { getLocalToday } from '../helpers';
import type { ProgressCounts } from './progress';

export type PaceAccessory = {
  text: string;
  color?: Color;
  tooltip: string;
};

/**
 * Linear pace vs deadline: expected completion = elapsed / span × total,
 * using activationDate when set, otherwise creationDate, through dueDate.
 * Prefers a task delta when ≥1; otherwise a day delta; otherwise "On track".
 */
export function formatPace(
  progress: ProgressCounts,
  dueDate: string,
  startDate: string,
  today = getLocalToday(),
): PaceAccessory | null {
  if (!dueDate || !startDate || progress.total <= 0 || progress.completed >= progress.total) {
    return null;
  }

  const start = dayjs(startDate).startOf('day');
  const due = dayjs(dueDate).startOf('day');
  if (!start.isValid() || !due.isValid() || due.isBefore(start)) return null;

  const spanDays = Math.max(1, due.diff(start, 'day'));
  const rawElapsed = today.diff(start, 'day');
  const elapsedDays = Math.min(Math.max(rawElapsed, 0), spanDays);
  const expectedCompleted = today.isAfter(due, 'day')
    ? progress.total
    : (elapsedDays / spanDays) * progress.total;

  const taskDelta = Math.round(progress.completed - expectedCompleted);
  if (taskDelta >= 1) {
    return {
      text: `${taskDelta} task${taskDelta === 1 ? '' : 's'} ahead`,
      color: Color.Green,
      tooltip: `Pace: ${progress.completed}/${progress.total} vs ~${Math.round(expectedCompleted)} expected by today`,
    };
  }
  if (taskDelta <= -1) {
    const behind = -taskDelta;
    return {
      text: `${behind} task${behind === 1 ? '' : 's'} behind`,
      color: Color.Orange,
      tooltip: `Pace: ${progress.completed}/${progress.total} vs ~${Math.round(expectedCompleted)} expected by today`,
    };
  }

  const idealElapsed = (progress.completed / progress.total) * spanDays;
  const dayDelta = Math.round(idealElapsed - elapsedDays);
  if (dayDelta >= 1) {
    return {
      text: `${dayDelta} day${dayDelta === 1 ? '' : 's'} ahead`,
      color: Color.Green,
      tooltip: `Pace: ${progress.completed}/${progress.total} by deadline ${due.format('MMM D')}`,
    };
  }
  if (dayDelta <= -1) {
    const behind = -dayDelta;
    return {
      text: `${behind} day${behind === 1 ? '' : 's'} behind`,
      color: Color.Orange,
      tooltip: `Pace: ${progress.completed}/${progress.total} by deadline ${due.format('MMM D')}`,
    };
  }

  return {
    text: 'On track',
    tooltip: `Pace: ${progress.completed}/${progress.total} matches schedule to ${due.format('MMM D')}`,
  };
}

/** Prefer When/start date; fall back to creation for the pace window. */
export function paceStartDate(activationDate: string, creationDate: string): string {
  if (activationDate) return activationDate;
  if (!creationDate) return '';
  const d = dayjs(creationDate);
  return d.isValid() ? d.format('YYYY-MM-DD') : '';
}
