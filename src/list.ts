// List logic, kept free of page state so it can be tested in Node.

export interface PullRequest {
  /** "owner/repo" */
  repo: string;
  number: number;
  /** "/owner/repo/pull/1" */
  path: string;
  /** The open tab, such as "/changes", or "" for the conversation. */
  tab: string;
}

export type State = "open" | "draft" | "merged" | "closed";

export interface ListItem {
  path: string;
  title: string;
  state?: State;
  author?: string;
}

export interface ListPage {
  items: ListItem[];
  maxPage: number;
  total?: number;
}

export type FetchPage = (listUrl: string, page: number) => Promise<ListPage>;

/** A window onto a GitHub pull request list. */
export interface Snapshot {
  /** Path and query of the list, without `page`. */
  listUrl: string;
  /** The page numbers covered by `items`. */
  first: number;
  last: number;
  /** In list order. */
  items: ListItem[];
  /** True once we know there is nothing before or after `items`. */
  start: boolean;
  end: boolean;
  /** How many pull requests the whole list has, if GitHub told us. */
  total?: number;
  /** True for the default list, which is sorted newest first. */
  byNumber?: boolean;
  /** True if the default list includes closed pull requests. */
  closed?: boolean;
}

export interface Neighbors {
  prev: ListItem | null;
  next: ListItem | null;
}

type Direction = 1 | -1;

const PR_PATH = /^\/([^/]+\/[^/]+)\/pull\/(\d+)(?:\/([^/]+))?/;
const LIST_PATH = /^\/(?:[^/]+\/[^/]+\/)?pulls(?:\/|$)/;
const PAGE_SIZE = 25;
// How far to look past drafts before giving up.
const MAX_PAGES = 10;
const TABS = new Set(["files", "changes", "commits", "checks"]);

export function parsePr(pathname: string): PullRequest | null {
  const [, repo, number, tab] = PR_PATH.exec(pathname) ?? [];
  if (!repo || !number) return null;
  return {
    repo,
    number: Number(number),
    path: `/${repo}/pull/${number}`,
    tab: tab && TABS.has(tab) ? `/${tab}` : "",
  };
}

export const isListPath = (pathname: string) => LIST_PATH.test(pathname);
export const samePath = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export const indexOf = (snap: Snapshot, path: string) =>
  snap.items.findIndex((item) => samePath(item.path, path));
const numberOf = (item: ListItem | undefined) => (item && parsePr(item.path)?.number) ?? Number.NaN;

export function unique(items: ListItem[]): ListItem[] {
  const byPath = new Map<string, ListItem>();
  for (const item of items) if (!byPath.has(item.path)) byPath.set(item.path, item);
  return [...byPath.values()];
}

// Items in `pages` that lie beyond the snapshot in direction `dir`. Anything
// on the near side is something new, and does not belong at this edge.
function beyond(snap: Snapshot, pages: ListPage[], dir: Direction): ListItem[] {
  const known = new Set(snap.items.map((item) => item.path.toLowerCase()));
  const isKnown = (item: ListItem) => known.has(item.path.toLowerCase());
  const items = pages.flatMap((page) => page.items);
  if (dir > 0) return unique(items.slice(items.findLastIndex(isKnown) + 1));
  const at = items.findIndex(isKnown);
  return unique(at < 0 ? items : items.slice(0, at));
}

// Adds one more page to the snapshot. Merging or opening PRs shifts items
// across page boundaries, so the edge page is re-read along with the new one.
// Otherwise items would be skipped.
async function extend(snap: Snapshot, dir: Direction, fetchPage: FetchPage): Promise<void> {
  const edge = dir > 0 ? snap.last : snap.first;
  const target = edge + dir;
  if (target < 1) {
    snap.start = true;
    return;
  }
  const [near, far] = await Promise.all([
    fetchPage(snap.listUrl, edge),
    fetchPage(snap.listUrl, target),
  ]);
  snap.total = near.total ?? snap.total;
  const fresh = beyond(snap, dir > 0 ? [near, far] : [far, near], dir);
  if (dir > 0) {
    snap.items.push(...fresh);
    if (far.items.length) snap.last = target;
    else snap.end = true;
  } else {
    snap.items.unshift(...fresh);
    snap.first = target;
    if (!far.items.length || target === 1) snap.start = true;
  }
}

// The indexes either side of `pr`, or null when the snapshot does not cover it.
function around(snap: Snapshot, pr: PullRequest): { before: number; after: number } | null {
  const i = indexOf(snap, pr.path);
  if (i >= 0) return { before: i - 1, after: i + 1 };
  // A closed PR is not in the default list, but its number has a place in it.
  const first = snap.items[0];
  if (!snap.byNumber || !first) return null;
  if (!samePath(parsePr(first.path)?.repo ?? "", pr.repo)) return null;
  const at = snap.items.findIndex((item) => numberOf(item) < pr.number);
  const after = at < 0 ? snap.items.length : at;
  return { before: after - 1, after };
}

async function find(
  snap: Snapshot,
  pr: PullRequest,
  dir: Direction,
  fetchPage: FetchPage,
  skip: (item: ListItem) => boolean,
): Promise<ListItem | null> {
  for (let pages = 0; ; pages++) {
    const place = around(snap, pr);
    if (!place) return null;
    let i = dir > 0 ? place.after : place.before;
    for (let item = snap.items[i]; item; i += dir, item = snap.items[i]) {
      if (!skip(item)) return item;
    }
    if (snap[dir > 0 ? "end" : "start"] || pages === MAX_PAGES) return null;
    await extend(snap, dir, fetchPage);
  }
}

/** Loads more of the list if needed. Null when the snapshot does not cover this PR. */
export async function neighbors(
  snap: Snapshot,
  pr: PullRequest,
  fetchPage: FetchPage,
  skip: (item: ListItem) => boolean = () => false,
): Promise<Neighbors | null> {
  if (!around(snap, pr)) return null;
  const prev = await find(snap, pr, -1, fetchPage, skip);
  const next = await find(snap, pr, 1, fetchPage, skip);
  return { prev, next };
}

/** The page number of an item: 1 for the first in the list, loaded or not. */
export const pageNumber = (snap: Snapshot, index: number) =>
  (snap.first - 1) * PAGE_SIZE + index + 1;

/** Where `pr` is in the list: { at: 4, of: "25+" }, or null if it is not in it. */
export function position(snap: Snapshot, pr: PullRequest): { at: number; of: string } | null {
  const i = indexOf(snap, pr.path);
  if (i < 0) return null;
  const at = pageNumber(snap, i);
  const loaded = pageNumber(snap, snap.items.length - 1);
  if (snap.total) return { at, of: String(Math.max(snap.total, loaded)) };
  const complete = snap.end || snap.items.length % PAGE_SIZE > 0;
  return { at, of: complete ? String(loaded) : `${loaded}+` };
}

/** Finds the page of the repo's PRs (newest first) where `pr` belongs. */
export async function defaultSnapshot(
  pr: PullRequest,
  fetchPage: FetchPage,
  closed = false,
): Promise<Snapshot> {
  const q = encodeURIComponent(`is:pr ${closed ? "" : "is:open "}sort:created-desc`);
  const listUrl = `/${pr.repo}/pulls?q=${q}`;
  let page = 1;
  let result = await fetchPage(listUrl, 1);
  let lo = 1;
  let hi = Math.max(1, result.maxPage);
  while (lo <= hi) {
    const { items } = result;
    if (items.length && numberOf(items[0]) < pr.number) hi = page - 1;
    else if (items.length && numberOf(items.at(-1)) > pr.number) lo = page + 1;
    else if (!items.length && page > 1) hi = page - 1;
    else break;
    if (lo > hi) break;
    page = (lo + hi) >> 1;
    result = await fetchPage(listUrl, page);
  }
  return {
    listUrl,
    first: page,
    last: page,
    items: result.items,
    start: page === 1,
    end: result.items.length === 0,
    total: result.total,
    byNumber: true,
    closed,
  };
}
