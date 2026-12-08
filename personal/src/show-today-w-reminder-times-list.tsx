import ReminderTodoList from './reminders/ReminderTodoList';

export default function Command() {
  return <ReminderTodoList withReminder={true} feature="Show Today (w/ Reminder Times) List" />;
}
