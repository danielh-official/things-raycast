import { getPreferenceValues } from '@raycast/api';

import { executeJxa } from '../api-jxa';
import type { ListMembership } from '../links/model';
import type { Todo } from '../types';

import { normalizeKvPrefs } from './model';

// Same local-date helper as api-jxa (not exported from there).
const formatLocalDateJxa = `(d => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
})`;

export type KvData = {
  todos: Todo[];
  membership: ListMembership;
};

/**
 * Open non-project to-dos whose notes may contain K/V markers, plus smart-list membership.
 * Prefers a cheap prefix substring check before shipping the full todo payload.
 */
export async function loadKvData(): Promise<KvData> {
  const preferences = getPreferenceValues<Preferences>();
  const { thingsAppIdentifier } = preferences;
  const { prefix } = normalizeKvPrefs({
    prefix: preferences.kvFieldPrefix,
    equator: preferences.kvEquator,
  });
  // Escape for embedding inside a single-quoted JXA string.
  const prefixLit = prefix.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

  return executeJxa(
    `
  const things = Application('${thingsAppIdentifier}');
  const listIds = (id) => things.lists.byId(id).toDos().map((t) => t.id());
  const membership = {
    inbox: listIds('TMInboxListSource'),
    today: listIds('TMTodayListSource'),
    anytime: listIds('TMNextListSource'),
    upcoming: listIds('TMCalendarListSource'),
    someday: listIds('TMSomedayListSource'),
  };
  const trashIds = new Set(listIds('TMTrashListSource'));
  const fmt = ${formatLocalDateJxa};
  const prefix = '${prefixLit}';

  const todos = things.toDos().reduce((out, todo) => {
    const props = todo.properties();
    if (props.status !== 'open' || props.pcls === 'project' || trashIds.has(props.id)) return out;
    const notes = props.notes || '';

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

    const projectNotes = project ? project.notes || '' : '';
    // Include to-dos that inherit K/V only from their project.
    if (!notes.includes(prefix) && !projectNotes.includes(prefix)) return out;

    let area = null;
    if (areaRef && !projectRef) {
      const areaProps = areaRef.properties();
      area = { id: areaProps.id, name: areaProps.name };
      areaTags = areaRef.tagNames() || '';
    }

    out.push({
      id: props.id,
      name: props.name || '',
      status: props.status,
      notes,
      tags: todo.tagNames(),
      dueDate: props.dueDate ? fmt(props.dueDate) : '',
      activationDate: props.activationDate ? fmt(props.activationDate) : '',
      creationDate: props.creationDate ? props.creationDate.toISOString() : '',
      isProject: false,
      areaTags: areaTags || null,
      project,
      area,
    });
    return out;
  }, []);

  return { todos, membership };
`,
    'Get K/V to-dos',
  ).then((data: { todos: Todo[]; membership: Record<string, string[]> }) => ({
    todos: data.todos,
    membership: {
      inbox: new Set(data.membership.inbox),
      today: new Set(data.membership.today),
      anytime: new Set(data.membership.anytime),
      upcoming: new Set(data.membership.upcoming),
      someday: new Set(data.membership.someday),
    },
  }));
}
