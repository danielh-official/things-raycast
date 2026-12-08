import EveningTodoList from './evening/EveningTodoList';

export default function Command() {
  return <EveningTodoList evening={false} feature="Show Today (Now) List" />;
}
