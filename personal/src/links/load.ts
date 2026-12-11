import { getPreferenceValues } from '@raycast/api';

import { executeJxa } from '../api-jxa';
import type { Todo } from '../types';

import { normalizeListMembership, type ListMembership } from './model';

// Same local-date helper as api-jxa (not exported from there).
const formatLocalDateJxa = `(d => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
})`;

export type LinksData = {
  todos: Todo[];
  membership: ListMembership;
};

/**
 * Open non-project to-dos (name + notes), excluding Upcoming, plus smart-list id membership via JXA.
 * Filters to items whose name or notes contain "://" to cut payload size; model
 * still validates real URLs.
 */
export async function loadLinksData(): Promise<LinksData> {
  const { thingsAppIdentifier } = getPreferenceValues<Preferences>();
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
  // Later start dates (Upcoming) are left out of the links list.
  const upcomingIds = new Set(membership.upcoming);
  const fmt = ${formatLocalDateJxa};

  const todos = things.toDos().reduce((out, todo) => {
    const props = todo.properties();
    if (props.status !== 'open' || props.pcls === 'project' || trashIds.has(props.id) || upcomingIds.has(props.id)) return out;
    const name = props.name || '';
    const notes = props.notes || '';
    if (!name.includes('://') && !notes.includes('://')) return out;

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
      name,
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
    'Get linked to-dos',
  ).then((data: { todos: Todo[]; membership: Record<string, string[]> }) => ({
    todos: data.todos,
    membership: normalizeListMembership(data.membership),
  }));
}
