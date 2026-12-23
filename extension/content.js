(() => {
  const { parsePr, isListPath, indexOf, neighbors, defaultSnapshot, unique } =
    globalThis.PRPaginator;
  const KEY = "pr-paginator:snapshot";
  const SHARED_TTL = 12 * 60 * 60 * 1000;

  // --- Reading lists ---------------------------------------------------------

  function readItems(doc) {
    // The second selector is GitHub's older list markup.
    const links = doc.querySelectorAll(
      'a[data-testid="listitem-title-link"], a[id^="issue_"][id$="_link"]',
    );
    const items = [];
    for (const a of links) {
      const pr = parsePr(new URL(a.getAttribute("href"), location.origin).pathname);
      if (pr) items.push({ path: pr.path, title: a.textContent.trim() });
    }
    return unique(items);
  }

  async function fetchPage(listUrl, page) {
    const url = new URL(listUrl, location.origin);
    url.searchParams.set("page", page);
    const res = await fetch(url, { headers: { Accept: "text/html" } });
    if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
    const doc = new DOMParser().parseFromString(await res.text(), "text/html");
    const pages = [...doc.querySelectorAll('a[href*="page="]')].map((a) =>
      Number(new URL(a.getAttribute("href"), location.origin).searchParams.get("page")),
    );
    return { items: readItems(doc), maxPage: Math.max(1, ...pages.filter(Boolean)) };
  }

  // --- Storage ---------------------------------------------------------------
  // sessionStorage keeps each tab on its own list. localStorage hands the list
  // to PRs opened in a new tab.

  function load(storage) {
    try {
      return JSON.parse(storage.getItem(KEY));
    } catch {
      return null;
    }
  }

  function save(storage, snap) {
    try {
      storage.setItem(KEY, JSON.stringify(snap));
    } catch {
      // Storage full or blocked: navigation still works, only without the cache.
    }
  }

  function captureList(event) {
    if (!isListPath(location.pathname)) return;
    const link = event.composedPath().find((el) => el instanceof HTMLAnchorElement);
    const pr = link && link.origin === location.origin && parsePr(link.pathname);
    if (!pr) return;
    const url = new URL(location.href);
    const page = Number(url.searchParams.get("page")) || 1;
    url.searchParams.delete("page");
    const snap = {
      listUrl: url.pathname + url.search,
      first: page,
      last: page,
      items: readItems(document),
      start: page === 1,
      end: false,
      savedAt: Date.now(),
    };
    if (indexOf(snap, pr.path) < 0) return;
    save(sessionStorage, snap);
    save(localStorage, snap);
  }

  async function resolve(pr) {
    const shared = load(localStorage);
    const candidates = [load(sessionStorage)];
    if (shared && Date.now() - shared.savedAt < SHARED_TTL) candidates.push(shared);

    let snap = candidates.find((s) => s && indexOf(s, pr.path) >= 0);
    snap ??= await defaultSnapshot(pr, fetchPage);
    const result = await neighbors(snap, pr, fetchPage);
    return { snap, prev: result?.prev ?? null, next: result?.next ?? null };
  }

  // --- UI --------------------------------------------------------------------

  const host = document.createElement("div");
  host.id = "pr-paginator";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      nav {
        position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%);
        z-index: 90; display: flex; overflow: hidden;
        font: 500 12px/20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        color: var(--fgColor-default, #1f2328);
        background: var(--overlay-bgColor, var(--bgColor-default, #fff));
        border: 1px solid var(--borderColor-default, #d1d9e0);
        border-radius: 8px;
        box-shadow: var(--shadow-floating-small, 0 4px 12px rgb(0 0 0 / .2));
      }
      a, button {
        all: unset; box-sizing: border-box; padding: 6px 12px; cursor: pointer;
        white-space: nowrap;
      }
      a + a, button { border-left: 1px solid var(--borderColor-default, #d1d9e0); }
      a[href]:hover, button:hover { background: var(--bgColor-neutral-muted, #818b981f); }
      a:focus-visible, button:focus-visible {
        outline: 2px solid var(--focus-outlineColor, #0969da); outline-offset: -2px;
        border-radius: 8px;
      }
      a:not([href]) { color: var(--fgColor-disabled, #818b98); cursor: default; }
      [hidden] { display: none; }
      @media print { nav { display: none; } }
    </style>
    <nav aria-label="Pull request navigation">
      <a id="prev">‹ Prev</a>
      <a id="list">Loading…</a>
      <a id="next">Next ›</a>
      <button id="retry" hidden>Retry</button>
    </nav>`;
  const ui = Object.fromEntries(
    ["prev", "list", "next", "retry"].map((id) => [id, root.getElementById(id)]),
  );

  function setLink(el, href, title) {
    if (href) el.setAttribute("href", href);
    else el.removeAttribute("href");
    el.title = title;
  }

  function setTarget(el, item, tab, key, emptyText) {
    if (!item) return setLink(el, null, emptyText);
    const { number, repo } = parsePr(item.path);
    setLink(el, item.path + tab, `${item.title}\n${repo}#${number}  (press ${key})`);
  }

  let run = 0;
  async function render(pr) {
    const id = ++run;
    setLink(ui.prev, null, "");
    setLink(ui.next, null, "");
    setLink(ui.list, null, "");
    ui.list.textContent = "Loading…";
    ui.retry.hidden = true;
    try {
      const { snap, prev, next } = await resolve(pr);
      if (id !== run) return;
      save(sessionStorage, snap);
      setTarget(ui.prev, prev, pr.tab, "[", "Start of the list");
      setTarget(ui.next, next, pr.tab, "]", "End of the list");
      const url = new URL(snap.listUrl, location.origin);
      ui.list.textContent = snap.byNumber ? "Open PRs" : "Your list";
      setLink(ui.list, snap.listUrl, url.searchParams.get("q") ?? "Back to the list");
    } catch (error) {
      if (id !== run) return;
      ui.list.textContent = "Couldn't load the list";
      ui.list.title = error.message;
      ui.retry.hidden = false;
    }
  }

  function onKey(event) {
    if (event.defaultPrevented || event.repeat || event.metaKey || !host.isConnected) return;
    // AltGr reports as ctrl+alt, and many layouts need it to type brackets.
    if ((event.ctrlKey || event.altKey) && !event.getModifierState("AltGraph")) return;
    const target = event.composedPath()[0];
    if (target.isContentEditable || target.closest?.("input, textarea, select")) return;
    const link = { "[": ui.prev, "]": ui.next }[event.key];
    if (link?.hasAttribute("href")) link.click();
  }

  // GitHub changes pages without reloading, in several different ways, so
  // watching the URL is the only signal that covers all of them.
  let shown = null;
  function sync() {
    const pr = parsePr(location.pathname);
    const current = pr && pr.path + pr.tab;
    if (pr && !host.isConnected) document.documentElement.append(host);
    if (!pr) host.remove();
    if (current === shown) return;
    shown = current;
    if (pr) render(pr);
  }

  for (const type of ["click", "auxclick", "contextmenu"]) {
    window.addEventListener(type, captureList, true);
  }
  window.addEventListener("keydown", onKey);
  ui.retry.addEventListener("click", () => render(parsePr(location.pathname)));
  setInterval(sync, 300);
  sync();
})();
