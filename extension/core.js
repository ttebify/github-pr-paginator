// List logic, kept free of page state so it can be tested in Node.
//
// A snapshot is a window onto a GitHub PR list:
//   listUrl   path + query of the list, without `page`
//   first/last  the page numbers covered by `items`
//   items     [{ path: "/owner/repo/pull/1", title }] in list order
//   start/end true once we know there is nothing before/after `items`
//   byNumber  true for the default list, which is sorted newest first
globalThis.PRPaginator = (() => {
  const PR_PATH = /^\/([^/]+\/[^/]+)\/pull\/(\d+)(?:\/([^/]+))?/;
  const LIST_PATH = /^\/(?:[^/]+\/[^/]+\/)?pulls(?:\/|$)/;
  const TABS = new Set(["files", "changes", "commits", "checks"]);

  function parsePr(pathname) {
    const m = PR_PATH.exec(pathname);
    if (!m) return null;
    return {
      repo: m[1],
      number: Number(m[2]),
      path: `/${m[1]}/pull/${m[2]}`,
      tab: TABS.has(m[3]) ? `/${m[3]}` : "",
    };
  }

  const isListPath = (pathname) => LIST_PATH.test(pathname);
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  const indexOf = (snap, path) => snap.items.findIndex((i) => same(i.path, path));
  const numberOf = (item) => parsePr(item.path).number;

  // Items in `pages` that lie beyond the snapshot in direction `dir`. Anything
  // on the near side is something new, and does not belong at this edge.
  function beyond(snap, pages, dir) {
    const known = new Set(snap.items.map((i) => i.path.toLowerCase()));
    const isKnown = (i) => known.has(i.path.toLowerCase());
    const items = pages.flatMap((p) => p.items);
    if (dir > 0) return unique(items.slice(items.findLastIndex(isKnown) + 1));
    const at = items.findIndex(isKnown);
    return unique(at < 0 ? items : items.slice(0, at));
  }

  // Merging or opening PRs shifts items across page boundaries, so the edge
  // page is re-read along with the new one. Otherwise items would be skipped.
  async function extend(snap, dir, fetchPage) {
    const flag = dir > 0 ? "end" : "start";
    for (let tries = 0; tries < 3 && !snap[flag]; tries++) {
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
      if (fresh.length) return;
    }
  }

  function unique(items) {
    const seen = new Set();
    return items.filter((i) => !seen.has(i.path) && seen.add(i.path));
  }

  // Returns { prev, next }, or null when the snapshot does not cover this PR.
  async function neighbors(snap, pr, fetchPage) {
    const around = () => {
      const i = indexOf(snap, pr.path);
      if (i >= 0) return [i - 1, i + 1];
      // A closed PR is not in the default list, but its number has a place in it.
      if (!snap.byNumber || !snap.items.length) return null;
      if (!same(parsePr(snap.items[0].path).repo, pr.repo)) return null;
      const at = snap.items.findIndex((item) => numberOf(item) < pr.number);
      return at < 0 ? [snap.items.length - 1, snap.items.length] : [at - 1, at];
    };
    let pos = around();
    if (!pos) return null;
    if (pos[0] < 0 && !snap.start) {
      await extend(snap, -1, fetchPage);
      pos = around();
    }
    if (pos[1] >= snap.items.length && !snap.end) {
      await extend(snap, 1, fetchPage);
      pos = around();
    }
    return { prev: snap.items[pos[0]] ?? null, next: snap.items[pos[1]] ?? null };
  }

  // Finds the page of the repo's open PRs (newest first) where `pr` belongs.
  async function defaultSnapshot(pr, fetchPage) {
    const q = encodeURIComponent("is:pr is:open sort:created-desc");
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
      byNumber: true,
    };
  }

  return { parsePr, isListPath, indexOf, neighbors, defaultSnapshot, unique };
})();
