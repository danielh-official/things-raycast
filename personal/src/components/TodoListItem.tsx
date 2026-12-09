import { List, Icon, Color } from '@raycast/api';
import { getProgressIcon } from '@raycast/utils';
import dayjs from 'dayjs';

import { formatPace, paceStartDate } from '../db/pace';
import type { ProgressCounts } from '../db/progress';
import { getDeadlineColor, getLocalToday, getTodoIcon } from '../helpers';

import TodoListItemActions from './TodoListItemActions';
import { CommandListName, Todo, List as TList } from '../types';

const getDueDateAccessory = (dueDate: string): List.Item.Accessory => {
  const diff = dayjs(dueDate).diff(getLocalToday(), 'day');
  const color = getDeadlineColor(dueDate);

  let text;
  if (Math.abs(diff) >= 15) {
    text = dayjs(dueDate).format('MMM D');
  } else if (diff === 0) {
    text = 'Due today';
  } else if (diff > 0) {
    text = `${diff} day${diff === 1 ? '' : 's'} left`;
  } else {
    text = `${-diff} day${diff === -1 ? '' : 's'} ago`;
  }

  return {
    text: { value: text, color },
    icon: { source: Icon.Flag, tintColor: color },
    tooltip: `Due date: ${dayjs(dueDate).format('dddd, MMMM D, YYYY')}`,
  };
};

type TodoListItemProps = {
  todo: Todo;
  refreshTodos: () => Promise<void>;
  commandListName: CommandListName;
  loadTodos?: () => Promise<Todo[]>;
  displayActivationDates?: boolean;
  tags?: string[];
  lists?: TList[];
  progress?: ProgressCounts;
  forceViewItems?: boolean;
};

export default function TodoListItem({
  todo,
  refreshTodos,
  commandListName,
  loadTodos,
  displayActivationDates,
  tags,
  lists,
  progress,
  forceViewItems,
}: TodoListItemProps) {
  const keywords = [
    todo.name,
    ...todo.notes.split(' '),
    todo.tags,
    todo.project?.name ?? '',
    todo.project?.tags ?? '',
    todo.area?.name ?? '',
    todo.project?.area?.name ?? '',
  ];

  const accessories: List.Item.Accessory[] = [];

  const showProgress = progress && progress.total > 0;
  const progressFraction = showProgress ? progress.completed / progress.total : 0;
  const progressTooltip = showProgress ? `${progress.completed}/${progress.total}` : undefined;

  if (showProgress && !todo.isProject) {
    accessories.push({
      icon: getProgressIcon(progressFraction, Color.Blue),
      tooltip: progressTooltip,
    });
  }

  if (progress && progress.total > 0 && todo.dueDate) {
    const pace = formatPace(progress, todo.dueDate, paceStartDate(todo.activationDate, todo.creationDate));
    if (pace) {
      accessories.push({
        text: { value: pace.text, color: pace.color },
        tooltip: pace.tooltip,
      });
    }
  }

  if (todo.tags) {
    for (const tag of todo.tags.split(', ').filter(Boolean)) {
      accessories.push({ tag, tooltip: `Tags: ${todo.tags}` });
    }
  }

  if (todo.activationDate && displayActivationDates) {
    const date = new Date(todo.activationDate);
    accessories.push({
      icon: Icon.Calendar,
      date,
      tooltip: `Start date: ${dayjs(todo.activationDate).format('dddd, MMMM D, YYYY')}`,
    });
  }

  if (todo.dueDate) {
    accessories.push(getDueDateAccessory(todo.dueDate));
  }

  const icon =
    showProgress && todo.isProject
      ? {
          value: getProgressIcon(progressFraction, Color.Blue),
          tooltip: `${progressTooltip} completed`,
        }
      : todo.status === 'canceled'
        ? { source: Icon.XMarkCircle, tintColor: Color.Red }
        : getTodoIcon(todo);

  return (
    <List.Item
      key={todo.id}
      title={todo.name}
      subtitle={todo.notes}
      icon={icon}
      keywords={keywords}
      accessories={accessories}
      actions={
        <TodoListItemActions
          todo={todo}
          refreshTodos={refreshTodos}
          commandListName={commandListName}
          loadTodos={loadTodos}
          lists={lists}
          tags={tags}
          viewChecklistItems={Boolean(
            forceViewItems || (progress && progress.total > 0 && !todo.isProject),
          )}
        />
      }
    />
  );
}
