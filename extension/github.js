// Everything that depends on GitHub's markup and internal URLs.
globalThis.PRPaginatorGitHub = (() => {
  const { parsePr, unique } = globalThis.PRPaginator;
  const PREVIEW_TTL = 5 * 60 * 1000;

  function stateOf(row) {
    const icon = row?.querySelector('svg[class*="octicon-git-"]')?.getAttribute("class") ?? "";
    if (icon.includes("draft")) return "draft";
    if (icon.includes("closed")) return "closed";
    if (icon.includes("merge")) return "merged";
    return "open";
  }

  function readItems(doc) {
    // The second selector is GitHub's older list markup.
    const links = doc.querySelectorAll(
      'a[data-testid="listitem-title-link"], a[id^="issue_"][id$="_link"]',
    );
    const items = [];
    for (const a of links) {
      const pr = parsePr(new URL(a.getAttribute("href"), location.origin).pathname);
      if (!pr) continue;
      const row = a.closest("li, .js-issue-row");
      const author = row?.querySelector('[data-testid="author-filter-link"]')?.textContent.trim();
      items.push({ path: pr.path, title: a.textContent.trim(), state: stateOf(row), author });
    }
    return unique(items);
  }

  function readTotal(doc) {
    try {
      const json = doc.querySelector('script[data-target="react-app.embeddedData"]').textContent;
      return JSON.parse(json).payload.repoPullsDashboardContentRoute.totalCount;
    } catch {
      return undefined;
    }
  }

  const parseHtml = (html) => new DOMParser().parseFromString(html, "text/html");

  async function fetchPage(listUrl, page) {
    const url = new URL(listUrl, location.origin);
    url.searchParams.set("page", page);
    const res = await fetch(url, { headers: { Accept: "text/html" } });
    if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
    const doc = parseHtml(await res.text());
    const pages = [...doc.querySelectorAll('a[href*="page="]')].map((a) =>
      Number(new URL(a.getAttribute("href"), location.origin).searchParams.get("page")),
    );
    return {
      items: readItems(doc),
      maxPage: Math.max(1, ...pages.filter(Boolean)),
      total: readTotal(doc),
    };
  }

  // --- Previews --------------------------------------------------------------
  // These are the small requests GitHub's own hover cards and PR pages make.

  async function get(path, accept) {
    const res = await fetch(path, {
      headers: { Accept: accept, "X-Requested-With": "XMLHttpRequest" },
    });
    if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
    return res;
  }

  async function fetchHovercard(path) {
    const doc = parseHtml(await (await get(`${path}/hovercard`, "text/html")).text());
    const text = (el) => el?.textContent.replace(/\s+/g, " ").trim() || undefined;
    const state = doc.querySelector(".State")?.title.replace("Status: ", "").toLowerCase();
    const refs = [...doc.querySelectorAll(".commit-ref")].map(text);
    return {
      state,
      base: refs[0],
      head: refs[1],
      excerpt: text(doc.querySelector("p")),
      review: text(doc.querySelector(".hovercard-icon + .lh-condensed")),
    };
  }

  const cache = new Map();

  async function loadPreview(path) {
    const json = async (name) =>
      (await get(`${path}/page_data/${name}`, "application/json")).json();
    const [card, description, diff] = await Promise.allSettled([
      fetchHovercard(path),
      json("description"),
      json("diffstat"),
    ]);
    if ([card, description, diff].every((r) => r.status === "rejected")) throw card.reason;
    return {
      ...card.value,
      bodyHtml: description.value?.bodyHtml,
      added: diff.value?.diffstat?.linesAdded,
      deleted: diff.value?.diffstat?.linesDeleted,
    };
  }

  function fetchPreview(path) {
    const hit = cache.get(path);
    if (hit && Date.now() - hit.at < PREVIEW_TTL) return hit.promise;
    const promise = loadPreview(path);
    cache.set(path, { at: Date.now(), promise });
    promise.catch(() => cache.delete(path));
    return promise;
  }

  // The row with Code, Issues, Pull requests and so on.
  const repoTabs = () => document.querySelector('nav[aria-label="Repository"]');

  return { readItems, fetchPage, fetchPreview, repoTabs, parseHtml };
})();
