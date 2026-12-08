import ReminderTodoList from './reminders/ReminderTodoList';

export default function Command() {
  return <ReminderTodoList withReminder={false} feature="Show Today (W/o Reminder Times) List" />;
}
