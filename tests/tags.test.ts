import { describe, expect, it } from "vitest";
import {
  countItemsWithAny,
  countUsage,
  countViaDescendants,
  descendantIds,
  itemTagLists,
  filterRows,
  sortRows,
  withAncestors,
  type Tag,
} from "../build/src/tags/model";

const tag = (
  id: string,
  name: string,
  parentId: string | null,
  count = 0,
  order = 0,
): Tag => ({
  id,
  name,
  parentId,
  count,
  order,
});

// Things order: Work, Desk, Urgent (under Work), Errands (under Desk), Alpha (under Urgent)
const tags = [
  tag("w", "Work", null, 5, 0),
  tag("d", "Desk", null, 0, 1),
  tag("u", "Urgent", "w", 9, 2),
  tag("e", "Errands", "d", 1, 3),
  tag("a", "Alpha", "u", 0, 4),
];
const rows = withAncestors(tags);
const names = (r: { name: string }[]) => r.map((x) => x.name);

describe("item counts", () => {
  const items = itemTagLists([
    { ids: ["1", "2"], tagNames: ["Work, Urgent", "Work"] },
    { ids: ["1", "3"], tagNames: ["Work, Urgent", "Errands,Work"] }, // item 1 again (e.g. also in Logbook)
    { ids: ["4"], tagNames: [""] },
  ]);

  it("counts direct uses once per item, across collections", () => {
    expect(Object.fromEntries(countUsage(items))).toEqual({
      Work: 3,
      Urgent: 1,
      Errands: 1,
    });
  });

  it("counts items carrying any of several tags once", () => {
    expect(countItemsWithAny(items, new Set(["Work", "Urgent"]))).toBe(3);
    expect(countItemsWithAny(items, new Set(["Urgent", "Errands"]))).toBe(2);
    expect(countItemsWithAny(items, new Set(["Nope"]))).toBe(0);
  });
});

describe("countViaDescendants", () => {
  it("counts items carrying any descendant tag once, only for tags with children", () => {
    const items = [
      ["Urgent"],
      ["Urgent", "Alpha"],
      ["Work", "Alpha"],
      ["Errands"],
      ["Work"],
    ];
    const via = countViaDescendants(tags, items);
    expect(Object.fromEntries(via)).toEqual({ w: 3, u: 2, d: 1 });
  });
});

describe("withAncestors", () => {
  it("builds the parent chain from the root down", () => {
    expect(rows.find((r) => r.id === "a")!.ancestors).toEqual([
      "Work",
      "Urgent",
    ]);
    expect(rows.find((r) => r.id === "w")!.ancestors).toEqual([]);
  });

  it("counts direct children only", () => {
    expect(rows.find((r) => r.id === "w")!.childCount).toBe(1);
    expect(rows.find((r) => r.id === "a")!.childCount).toBe(0);
  });

  it("survives a cycle", () => {
    const loop = withAncestors([tag("x", "X", "y"), tag("y", "Y", "x")]);
    expect(loop[0].ancestors).toEqual(["Y"]);
  });
});

describe("descendantIds", () => {
  it("returns all nested children, not the tag itself", () => {
    expect([...descendantIds(tags, "w")].sort()).toEqual(["a", "u"]);
    expect(descendantIds(tags, "a").size).toBe(0);
  });
});

describe("filterRows", () => {
  it("counts a tag as used when only its children have items", () => {
    const via = new Map([["d", 1]]); // Desk: no direct items, Errands has one
    expect(names(filterRows(rows, "used", via))).toEqual([
      "Work",
      "Desk",
      "Urgent",
      "Errands",
    ]);
    expect(names(filterRows(rows, "unused", via))).toEqual(["Alpha"]);
    expect(filterRows(rows, "all", via)).toHaveLength(5);
  });

  it("root level is relative to the list's root; no children means leaf tags", () => {
    const via = new Map<string, number>();
    expect(names(filterRows(rows, "root", via))).toEqual(["Work", "Desk"]);
    expect(names(filterRows(rows, "root", via, "w"))).toEqual(["Urgent"]); // inside Show Child Tags for Work
    expect(names(filterRows(rows, "leaf", via))).toEqual(["Errands", "Alpha"]);
  });
});

describe("sortRows", () => {
  it("name: the tag's own name, regardless of parents", () => {
    expect(names(sortRows(rows, "name"))).toEqual([
      "Alpha",
      "Desk",
      "Errands",
      "Urgent",
      "Work",
    ]);
  });
  it("path (form parent list): families cluster, parent before children", () => {
    expect(names(sortRows(rows, "path"))).toEqual([
      "Desk",
      "Errands",
      "Work",
      "Urgent",
      "Alpha",
    ]);
  });
  it("things: original order", () => {
    expect(names(sortRows(rows, "things"))).toEqual([
      "Work",
      "Desk",
      "Urgent",
      "Errands",
      "Alpha",
    ]);
  });
  it("usage: direct and descendant counts desc, ties by name", () => {
    const via = new Map([
      ["w", 6],
      ["d", 10],
    ]);
    expect(names(sortRows(rows, "usage", via))).toEqual([
      "Work",
      "Desk",
      "Urgent",
      "Errands",
      "Alpha",
    ]);
  });
});
