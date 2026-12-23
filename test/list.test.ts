import assert from "node:assert/strict";
import { test } from "node:test";
import {
  defaultSnapshot,
  isListPath,
  type ListItem,
  neighbors,
  type PullRequest,
  parsePr,
  position,
  type Snapshot,
} from "../src/list.ts";

const SIZE = 3;
const item = (n: number): ListItem => ({ path: `/o/r/pull/${n}`, title: `PR ${n}` });
const pull = (n: number) => parsePr(`/o/r/pull/${n}`) as PullRequest;
const num = (i: ListItem | null) => i && Number(i.path.split("/").at(-1));

// `list` is mutable, so tests can merge or open PRs between fetches.
function server(list: number[]) {
  const fetchPage = async (_url: string, page: number) => {
    fetchPage.calls++;
    return {
      items: list.slice((page - 1) * SIZE, page * SIZE).map(item),
      maxPage: Math.ceil(list.length / SIZE),
    };
  };
  fetchPage.calls = 0;
  return fetchPage;
}
const snapshot = (list: number[], page: number): Snapshot => ({
  listUrl: "/o/r/pulls",
  first: page,
  last: page,
  start: page === 1,
  end: false,
  items: list.slice((page - 1) * SIZE, page * SIZE).map(item),
});
const around = async (snap: Snapshot, n: number, f: ReturnType<typeof server>) => {
  const r = await neighbors(snap, pull(n), f);
  return r && [num(r.prev), num(r.next)];
};

test("parses PR and list URLs", () => {
  assert.equal(parsePr("/o/r/pull/12/changes/abc")?.tab, "/changes");
  assert.equal(parsePr("/o/r/pull/12")?.tab, "");
  assert.equal(parsePr("/o/r/pulls"), null);
  assert.equal(parsePr("/o/r/issues/12"), null);
  for (const p of ["/pulls", "/pulls/inbox", "/o/r/pulls", "/o/r/pulls/someone"])
    assert.ok(isListPath(p));
  assert.ok(!isListPath("/o/r/pull/1"));
});

test("moves within a page without fetching", async () => {
  const list = [9, 4, 7, 1];
  const f = server(list);
  assert.deepEqual(await around(snapshot(list, 1), 4, f), [9, 7]);
  assert.equal(f.calls, 0);
});

test("crosses page boundaries both ways and stops at the ends", async () => {
  const list = [9, 4, 7, 1, 8, 2, 5];
  const f = server(list);
  const snap = snapshot(list, 2);
  assert.deepEqual(await around(snap, 1, f), [7, 8]);
  assert.deepEqual(await around(snap, 2, f), [8, 5]);
  assert.deepEqual(await around(snap, 5, f), [2, null]);
  assert.deepEqual(await around(snap, 9, f), [null, 4]);
});

test("a full last page ends the list", async () => {
  const list = [3, 2, 1];
  assert.deepEqual(await around(snapshot(list, 1), 1, server(list)), [2, null]);
});

test("does not skip a PR when others are merged mid-review", async () => {
  const list = [9, 4, 7, 1, 8, 2];
  const f = server(list);
  const snap = snapshot(list, 1);
  list.splice(0, 2); // 9 and 4 merged: 1 and 8 move up to page 1
  assert.deepEqual(await around(snap, 7, f), [4, 1]);
  assert.deepEqual(await around(snap, 1, f), [7, 8]);
});

test("does not repeat a PR when a new one is opened mid-review", async () => {
  const list = [9, 8, 7, 6, 5, 4];
  const f = server(list);
  const snap = snapshot(list, 1);
  list.unshift(10);
  assert.deepEqual(await around(snap, 7, f), [8, 6]);

  const back = snapshot([9, 8, 7, 6, 5, 4], 2);
  assert.deepEqual(await around(back, 6, f), [7, 5]);
});

test("default list finds every open or closed PR", async () => {
  const list: number[] = [];
  for (let n = 200; n > 0; n -= 2) list.push(n);
  for (let n = 1; n <= 201; n++) {
    const f = server(list);
    const snap = await defaultSnapshot(pull(n), f);
    const expected = [list.filter((x) => x > n).at(-1) ?? null, list.find((x) => x < n) ?? null];
    assert.deepEqual(await around(snap, n, f), expected, `PR ${n}`);
    assert.ok(f.calls <= 11, `${f.calls} fetches for PR ${n}`);
  }
});

test("handles a repo with no open PRs", async () => {
  const f = server([]);
  const snap = await defaultSnapshot(pull(5), f);
  assert.equal(await around(snap, 5, f), null);
});

test("skips drafts, across pages too", async () => {
  const list = [9, 8, 7, 6, 5, 4, 3];
  const f = server(list);
  const drafts = new Set([8, 6, 5, 4]);
  const skip = (i: ListItem) => drafts.has(num(i) ?? 0);
  const go = async (snap: Snapshot, n: number) => {
    const r = await neighbors(snap, pull(n), f, skip);
    return r && [num(r.prev), num(r.next)];
  };
  assert.deepEqual(await go(snapshot(list, 1), 7), [9, 3]);
  assert.deepEqual(await go(snapshot(list, 3), 3), [7, null]);
});

test("reports the position in the list", () => {
  const items = Array.from({ length: 25 }, (_, i) => item(100 - i));
  const snap: Snapshot = {
    listUrl: "/o/r/pulls",
    first: 1,
    last: 1,
    items,
    start: true,
    end: false,
  };
  const at = (s: Snapshot, n: number) => position(s, pull(n));
  assert.deepEqual(at(snap, 97), { at: 4, of: "25+" });
  assert.deepEqual(at({ ...snap, end: true }, 97), { at: 4, of: "25" });
  assert.deepEqual(at({ ...snap, first: 3, total: 881 }, 97), { at: 54, of: "881" });
  assert.deepEqual(at({ ...snap, items: items.slice(0, 7) }, 97), { at: 4, of: "7" });
  assert.equal(at(snap, 1), null);
});

test("the default list can include closed PRs", async () => {
  const urls: string[] = [];
  const f = async (url: string) => {
    urls.push(decodeURIComponent(url));
    return { items: [item(5)], maxPage: 1 };
  };
  await defaultSnapshot(pull(5), f);
  await defaultSnapshot(pull(5), f, true);
  assert.match(urls[0] ?? "", /is:open/);
  assert.doesNotMatch(urls[1] ?? "", /is:open/);
});
