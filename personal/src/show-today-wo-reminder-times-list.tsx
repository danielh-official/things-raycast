import ReminderTodoList from './reminders/ReminderTodoList';

export default function Command() {
  return (
    <ReminderTodoList withReminder={false} feature="Show Today (w/o Reminder Times) List" />
  );
}
