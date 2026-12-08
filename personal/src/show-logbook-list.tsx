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
 * Logbook to-dos (completed / canceled), newest logged-at first.
 * Things exposes logged time as completionDate or cancellationDate.
 * Stored in `creationDate` so TodoList can group by day (Todo has no logged field).
 */
async function loadLogbookTodos(): Promise<Todo[]> {
  const { thingsAppIdentifier } = getPreferenceValues<Preferences>();
  return executeJxa(
    `
  const things = Application('${thingsAppIdentifier}');
  const fmt = ${formatLocalDateJxa};

  const todos = things.lists.byId('TMLogbookListSource').toDos().reduce((out, todo) => {
    const props = todo.properties();
    if (props.pcls === 'project') return out;

    const logged = props.completionDate || props.cancellationDate;
    if (!logged) return out;
    const loggedMs = logged.getTime();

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

    out.push({
      id: props.id,
      name: props.name,
      status: props.status,
      notes: props.notes || '',
      tags: todo.tagNames(),
      dueDate: props.dueDate ? fmt(props.dueDate) : '',
      activationDate: props.activationDate ? fmt(props.activationDate) : '',
      // Carry logged-at here for day grouping / sort (see loader comment).
      creationDate: new Date(loggedMs).toISOString(),
      loggedMs,
      isProject: false,
      areaTags: areaTags || null,
      project,
      area,
    });
    return out;
  }, []);

  todos.sort((a, b) => b.loggedMs - a.loggedMs || a.name.localeCompare(b.name));
  for (const t of todos) delete t.loggedMs;
  return todos;
`,
    'Get logbook to-dos',
  );
}

const Command = () => (
  <TodoList
    commandListName="logbook"
    loadTodos={loadLogbookTodos}
    groupBy="creationDate"
    dateGroupOrder="desc"
  />
);

export default Command;
