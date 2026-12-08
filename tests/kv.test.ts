import { describe, expect, it } from 'vitest';
import {
  buildFieldRows,
  buildValueRows,
  effectiveKvMap,
  mergeKvIntoNotes,
  normalizeKvPrefs,
  parseKvFromNotes,
  stripKvMarkers,
  todoIdsFor,
} from '../personal/src/kv/model';

describe('normalizeKvPrefs', () => {
  it('defaults empty to @ and =', () => {
    expect(normalizeKvPrefs({})).toEqual({ prefix: '@', equator: '=' });
    expect(normalizeKvPrefs({ prefix: '', equator: '' })).toEqual({ prefix: '@', equator: '=' });
  });
});

describe('parseKvFromNotes', () => {
  it('parses @key=value', () => {
    const m = parseKvFromNotes('hello\n@key=value\n');
    expect([...m.entries()]).toEqual([['key', ['value']]]);
  });

  it('splits comma values and trims', () => {
    const m = parseKvFromNotes('@key= value , other ');
    expect(m.get('key')).toEqual(['value', 'other']);
  });

  it('merges multiple occurrences of the same key', () => {
    const m = parseKvFromNotes('@key=value\n@key=other\n@key=value');
    expect(m.get('key')).toEqual(['value', 'other']);
  });

  it('respects custom prefix and equator', () => {
    const m = parseKvFromNotes('$key: value', { prefix: '$', equator: ':' });
    expect(m.get('key')).toEqual(['value']);
  });

  it('ignores titles-only style without matching prefix', () => {
    expect(parseKvFromNotes('key=value').size).toBe(0);
  });
});

describe('mergeKvIntoNotes / stripKvMarkers', () => {
  it('appends a marker and preserves body text', () => {
    expect(mergeKvIntoNotes('Hello', 'key', ['value'])).toBe('Hello\n\n@key=value');
  });

  it('merges values into an existing field', () => {
    expect(mergeKvIntoNotes('@key=value', 'key', ['other'])).toBe('@key=value,other');
  });

  it('strips marker lines', () => {
    expect(stripKvMarkers('Note\n@key=value\nMore')).toBe('Note\nMore');
  });
});

describe('project inheritance', () => {
  it('inherits project notes into effective map', () => {
    const map = effectiveKvMap({ id: '1', notes: '@mood=hype', projectNotes: '@key=value' });
    expect(map.get('key')).toEqual(['value']);
    expect(map.get('mood')).toEqual(['hype']);
  });

  it('counts todos that only inherit from project', () => {
    const todos = [
      { id: '1', notes: '', projectNotes: '@key=value' },
      { id: '2', notes: '@key=value' },
    ];
    expect(buildFieldRows(todos).map((r) => [r.field, r.todoCount])).toEqual([['key', 2]]);
    expect(todoIdsFor(todos, 'key', 'value').sort()).toEqual(['1', '2']);
  });
});

describe('buildFieldRows / buildValueRows / todoIdsFor', () => {
  const todos = [
    { id: '1', notes: '@key=value\n@mood=hype' },
    { id: '2', notes: '@key=value,other' },
    { id: '3', notes: '@mood=chill' },
  ];

  it('counts distinct tasks per field and sorts desc', () => {
    expect(buildFieldRows(todos).map((r) => [r.field, r.todoCount])).toEqual([
      ['key', 2],
      ['mood', 2],
    ]);
  });

  it('lists values for a field with counts', () => {
    expect(buildValueRows(todos, 'key').map((r) => [r.value, r.todoCount])).toEqual([
      ['value', 2],
      ['other', 1],
    ]);
  });

  it('resolves todo ids for a field=value', () => {
    expect(todoIdsFor(todos, 'key', 'other').sort()).toEqual(['2']);
    expect(todoIdsFor(todos, 'mood', 'hype').sort()).toEqual(['1']);
  });
});
