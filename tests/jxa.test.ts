import { runInNewContext, Script } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { buildScript, type Command } from '../build/src/tags/jxa';

const APP_ID = 'com.culturedcode.ThingsMac.beta';

// Same wrapper `executeJxa` uses around `buildScript`'s body.
const wrap = (body: string) => `JSON.stringify((function(){${body}})())`;

const commands: Command[] = [
  { op: 'fetch' },
  { op: 'create', name: 'a "quoted" \\ name', parentId: null },
  { op: 'update', id: 't1', name: 'x', parentId: 't2' },
  { op: 'delete', id: 't1' },
  { op: 'merge', sourceId: 't1', targetId: 't2' },
];

describe('buildScript', () => {
  it.each(commands)('produces parseable JavaScript for $op', (cmd) => {
    expect(() => new Script(wrap(buildScript(cmd, APP_ID)))).not.toThrow();
  });

  it('runs with only a JXA global in scope', () => {
    const collection = { id: () => ['i1'], tagNames: () => ['a, b'] };
    const things = {
      tags: { id: () => ['t1'], name: () => ['a'], parentTag: { id: () => [null] } },
      toDos: collection,
      projects: collection,
      areas: collection,
      lists: { byId: () => ({ toDos: collection }) },
    };
    const result = runInNewContext(wrap(buildScript({ op: 'fetch' }, APP_ID)), {
      Application: (id: string) => (id === APP_ID ? things : undefined),
    });
    expect(JSON.parse(result)).toEqual({
      tags: { ids: ['t1'], names: ['a'], parentIds: [null] },
      items: Array(5).fill({ ids: ['i1'], tagNames: ['a, b'] }),
    });
  });
});
