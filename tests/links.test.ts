import { describe, expect, it } from 'vitest';
import {
  buildDomainRows,
  buildLinkDetail,
  classifyTodo,
  extractUrls,
  filterTodosBySmartList,
  groupTodosBySmartList,
  normalizeListMembership,
  normalizeUrl,
  type ListMembership,
} from '../personal/src/links/model';

describe('extractUrls', () => {
  it('finds raw and markdown urls, deduped', () => {
    const text =
      'See https://www.boot.dev/lessons/aaa and [again](https://www.boot.dev/lessons/aaa) plus https://example.com/x.';
    expect(extractUrls(text)).toEqual(['https://www.boot.dev/lessons/aaa', 'https://example.com/x']);
  });
});

describe('normalizeUrl', () => {
  it('strips www for keys', () => {
    const n = normalizeUrl('https://www.boot.dev/lessons/c33ba490-ccaf-4e50-a306-43c5bf721ea5')!;
    expect(n.host).toBe('boot.dev');
    expect(n.key).toBe('boot.dev/lessons/c33ba490-ccaf-4e50-a306-43c5bf721ea5');
  });
});

describe('app URL schemes', () => {
  it('extracts, groups under the scheme and keeps the original href', () => {
    const todos = [
      { id: '1', name: 'A', notes: 'Open things:///show?id=abc and [vault](obsidian://open?vault=x).' },
      { id: '2', name: 'B', notes: 'things:///show?id=def' },
    ];
    expect(extractUrls(todos[0].notes)).toEqual(['obsidian://open?vault=x', 'things:///show?id=abc']);
    expect(buildDomainRows(todos).map((r) => [r.key, r.todoCount])).toEqual([
      ['things:', 2],
      ['obsidian:', 1],
    ]);
    const detail = buildLinkDetail('things:', todos)!;
    expect(detail.sublinks.map((l) => [l.key, l.href])).toEqual([
      ['things:/show?id=abc', 'things:///show?id=abc'],
      ['things:/show?id=def', 'things:///show?id=def'],
    ]);
    expect(extractUrls('note: nothing here')).toEqual([]);
  });

  it('keeps bare scheme links like things:/// and bear:///', () => {
    const todos = [{ id: '1', name: 'Test', notes: '- bear:///\n- things:///' }];
    expect(buildDomainRows(todos).map((r) => [r.key, r.href])).toEqual([
      ['bear:', 'bear:///'],
      ['things:', 'things:///'],
    ]);
    expect(buildLinkDetail('things:', todos)!.todoIds).toEqual(['1']);
  });
});

describe('buildDomainRows', () => {
  it('lists one flat row per domain', () => {
    const domains = buildDomainRows([
      {
        id: '1',
        name: 'Lesson A',
        notes: 'https://www.boot.dev/lessons/c33ba490-ccaf-4e50-a306-43c5bf721ea5',
      },
      {
        id: '2',
        name: 'Lesson B',
        notes: 'https://www.boot.dev/lessons/07c71a3f-742b-40c6-a775-f289eb417190',
      },
      { id: '3', name: 'PR', notes: 'https://github.com/raycast/extensions/pull/1' },
    ]);

    expect(domains.map((d) => d.key)).toEqual(['boot.dev', 'github.com']);
    expect(domains.map((d) => d.todoCount)).toEqual([2, 1]);
  });
});

describe('buildLinkDetail', () => {
  const todos = [
    { id: '1', name: 'A', notes: 'https://www.boot.dev/lessons/aaa' },
    { id: '2', name: 'B', notes: 'https://www.boot.dev/lessons/bbb' },
  ];

  it('domain shows path children as sublinks', () => {
    const domain = buildLinkDetail('boot.dev', todos)!;
    expect(domain.sublinks.map((s) => s.key)).toEqual(['boot.dev/lessons']);
    expect(domain.todoIds.sort()).toEqual(['1', '2']);
  });

  it('path shows leaf urls as sublinks', () => {
    const path = buildLinkDetail('boot.dev/lessons', todos)!;
    expect(path.sublinks).toHaveLength(2);
    expect(path.todoIds.sort()).toEqual(['1', '2']);
  });

  it('leaf has its own todos and no sublinks', () => {
    const leaf = buildLinkDetail('boot.dev/lessons/aaa', todos)!;
    expect(leaf.todoIds).toEqual(['1']);
    expect(leaf.sublinks).toEqual([]);
  });
});

describe('classifyTodo / groupTodosBySmartList', () => {
  const membership: ListMembership = {
    today: ['t'],
    inbox: ['i', 't'],
    upcoming: [],
    anytime: ['t', 'a'],
    someday: ['s'],
  };

  it('prefers Today over Inbox/Anytime', () => {
    expect(classifyTodo('t', membership)).toBe('today');
    expect(classifyTodo('i', membership)).toBe('inbox');
    expect(classifyTodo('a', membership)).toBe('anytime');
    expect(classifyTodo('x', membership)).toBe('other');
  });

  it('buckets todos exclusively', () => {
    const grouped = groupTodosBySmartList(
      [
        { id: 't', name: 'Today' },
        { id: 'i', name: 'Inbox' },
        { id: 'a', name: 'Anytime' },
        { id: 's', name: 'Someday' },
        { id: 'x', name: 'Other' },
      ],
      membership,
    );
    expect(grouped.today.map((t) => t.id)).toEqual(['t']);
    expect(grouped.inbox.map((t) => t.id)).toEqual(['i']);
    expect(grouped.anytime.map((t) => t.id)).toEqual(['a']);
    expect(grouped.someday.map((t) => t.id)).toEqual(['s']);
    expect(grouped.other.map((t) => t.id)).toEqual(['x']);
  });

  it('filterTodosBySmartList keeps all or one bucket', () => {
    const todos = [{ id: 't' }, { id: 'i' }, { id: 'a' }, { id: 'x' }];
    expect(filterTodosBySmartList(todos, membership, 'all').map((t) => t.id)).toEqual(['t', 'i', 'a', 'x']);
    expect(filterTodosBySmartList(todos, membership, 'today').map((t) => t.id)).toEqual(['t']);
    expect(filterTodosBySmartList(todos, membership, 'anytime').map((t) => t.id)).toEqual(['t', 'a']);
    expect(filterTodosBySmartList(todos, membership, 'other').map((t) => t.id)).toEqual(['x']);
  });

  it('normalizeListMembership recovers arrays and ignores dead Sets from cache', () => {
    expect(normalizeListMembership({ today: ['t'], inbox: ['i'] })).toEqual({
      inbox: ['i'],
      today: ['t'],
      anytime: [],
      upcoming: [],
      someday: [],
    });
    // JSON round-trip turns Set into {}
    expect(normalizeListMembership({ today: {} }).today).toEqual([]);
    expect(normalizeListMembership({ today: new Set(['t']) }).today).toEqual(['t']);
  });
});
