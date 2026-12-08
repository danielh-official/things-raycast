import { getPreferenceValues } from '@raycast/api';

import { executeJxa } from './api-jxa';
import TodoList from './components/TodoList';
import type { Todo } from './types';

// Same local-date helper as api-jxa (not exported from there).
const formatLocalDateJxa = `(d => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
})`;

/**
 * Open to-dos excluding Trash, projects, and anything with a later start date
 * (Things Upcoming list, or activationDate after today). Oldest-created first
 * (furthest past first); UI groups by creation day.
 */
async function loadLastCreatedTodos(): Promise<Todo[]> {
  const { thingsAppIdentifier } = getPreferenceValues<Preferences>();
  return executeJxa(
    `
  const things = Application('${thingsAppIdentifier}');
  const listIds = (id) => things.lists.byId(id).toDos().map((t) => t.id());
  const trashIds = new Set(listIds('TMTrashListSource'));
  // Upcoming = scheduled When still in the future (later start date).
  const upcomingIds = new Set(listIds('TMCalendarListSource'));
  const fmt = ${formatLocalDateJxa};
  const today = fmt(new Date());

  const todos = things.toDos().reduce((out, todo) => {
    const props = todo.properties();
    if (props.status !== 'open' || props.pcls === 'project' || trashIds.has(props.id)) return out;
    if (upcomingIds.has(props.id)) return out;

    const activationDate = props.activationDate ? fmt(props.activationDate) : '';
    if (activationDate && activationDate > today) return out;

    let areaTags = '';
    const areaRef = props.area;
    let project = null;
    const projectRef = props.project;
    if (projectRef) {
      const projectProps = projectRef.properties();
      let projectArea = null;
      const projectAreaRef = projectProps.area;
      if (projectAreaRef) {
        const areaProps = projectAreaRef.properties();
        projectArea = { id: areaProps.id, name: areaProps.name };
        areaTags = projectAreaRef.tagNames() || '';
      }
      project = {
        id: projectProps.id,
        name: projectProps.name,
        status: projectProps.status,
        notes: projectProps.notes || '',
        tags: projectRef.tagNames(),
        dueDate: projectProps.dueDate ? fmt(projectProps.dueDate) : '',
        activationDate: projectProps.activationDate ? fmt(projectProps.activationDate) : '',
        area: projectArea,
      };
    }

    let area = null;
    if (areaRef && !projectRef) {
      const areaProps = areaRef.properties();
      area = { id: areaProps.id, name: areaProps.name };
      areaTags = areaRef.tagNames() || '';
    }

    const createdMs = props.creationDate ? props.creationDate.getTime() : 0;
    out.push({
      id: props.id,
      name: props.name,
      status: props.status,
      notes: props.notes || '',
      tags: todo.tagNames(),
      dueDate: props.dueDate ? fmt(props.dueDate) : '',
      activationDate,
      creationDate: createdMs ? new Date(createdMs).toISOString() : '',
      createdMs,
      isProject: false,
      areaTags: areaTags || null,
      project,
      area,
    });
    return out;
  }, []);

  // Oldest created first (ascending / furthest past first).
  todos.sort((a, b) => a.createdMs - b.createdMs || a.name.localeCompare(b.name));
  for (const t of todos) delete t.createdMs;
  return todos;
`,
    'Get last-created to-dos',
  );
}

const Command = () => (
  <TodoList
    commandListName="anytime"
    loadTodos={loadLastCreatedTodos}
    groupBy="creationDate"
    displayActivationDates
  />
);

export default Command;
