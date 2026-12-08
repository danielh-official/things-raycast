import EveningTodoList from './evening/EveningTodoList';

export default function Command() {
  return <EveningTodoList evening={true} feature="Show Today (This Evening) List" />;
}
