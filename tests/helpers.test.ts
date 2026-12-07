import { describe, expect, it } from 'vitest';
import { organizeLists } from '../published/src/helpers';
import { capitalize, getDateString, plural } from '../published/src/utils';

describe('utils', () => {
  it('pluralizes', () => {
    expect(plural(1, 'tag')).toBe('1 tag');
    expect(plural(3, 'tag')).toBe('3 tags');
  });

  it('capitalizes', () => {
    expect(capitalize('inbox')).toBe('Inbox');
  });

  it('formats dates as YYYY-MM-DD', () => {
    expect(getDateString(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('organizeLists', () => {
  it('puts area-less projects first, then each area followed by its projects', () => {
    const lists = organizeLists(
      [
        { id: 'p1', name: 'Loose' },
        { id: 'p2', name: 'In area', area: { id: 'a1' } },
      ] as never,
      [{ id: 'a1', name: 'Area' }] as never,
    );
    expect(lists.map((l) => [l.type, l.id])).toEqual([
      ['project', 'p1'],
      ['area', 'a1'],
      ['project', 'p2'],
    ]);
  });
});
