(() => {
  const { parsePr, isListPath, indexOf, neighbors, defaultSnapshot } = globalThis.PRPaginator;
  const { readItems, fetchPage } = globalThis.PRPaginatorGitHub;
  const LIST_KEY = "pr-paginator:snapshot";
  const SETTINGS_KEY = "pr-paginator:settings";
  const VISITED_KEY = "pr-paginator:visited";
  const SHARED_TTL = 12 * 60 * 60 * 1000;
  const MAX_VISITED = 2000;
  const DEFAULTS = {
    position: "bottom-center",
    previews: true,
    skipDrafts: false,
    includeClosed: false,
  };

  // --- Storage ---------------------------------------------------------------
  // sessionStorage keeps each tab on its own list. localStorage hands the list
  // to PRs opened in a new tab, and holds settings and visited marks.

  function load(storage, key) {
    try {
      return JSON.parse(storage.getItem(key));
    } catch {
      return null;
    }
  }

  function save(storage, key, value) {
    try {
      storage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage full or blocked: navigation still works, only without the cache.
    }
  }

  let settings = { ...DEFAULTS, ...load(localStorage, SETTINGS_KEY) };
  let visited = new Set(load(localStorage, VISITED_KEY));

  function markVisited(pr) {
    const key = pr.path.toLowerCase();
    // Read again first, because other tabs add to it too.
    visited = new Set(load(localStorage, VISITED_KEY));
    visited.delete(key);
    visited.add(key);
    save(localStorage, VISITED_KEY, [...visited].slice(-MAX_VISITED));
  }

  // --- Lists -----------------------------------------------------------------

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
    save(sessionStorage, LIST_KEY, snap);
    save(localStorage, LIST_KEY, snap);
  }

  async function resolve(pr) {
    const shared = load(localStorage, LIST_KEY);
    const candidates = [load(sessionStorage, LIST_KEY)];
    if (shared && Date.now() - shared.savedAt < SHARED_TTL) candidates.push(shared);

    const { includeClosed, skipDrafts } = settings;
    let snap = candidates.find(
      (s) =>
        s && indexOf(s, pr.path) >= 0 && (!s.byNumber || Boolean(s.closed) === includeClosed),
    );
    snap ??= await defaultSnapshot(pr, fetchPage, includeClosed);
    const skip = (item) => skipDrafts && item.state === "draft";
    const result = await neighbors(snap, pr, fetchPage, skip);
    return { pr, snap, prev: result?.prev ?? null, next: result?.next ?? null };
  }

  // --- Page ------------------------------------------------------------------

  const ui = globalThis.PRPaginatorUI.create({
    getSettings: () => settings,
    onSetting(name, value) {
      settings = { ...settings, [name]: value };
      save(localStorage, SETTINGS_KEY, settings);
      applySettings(name);
    },
    isVisited: (path) => visited.has(path.toLowerCase()),
    onClearVisited() {
      visited = new Set();
      save(localStorage, VISITED_KEY, []);
    },
    onRetry: () => render(parsePr(location.pathname)),
  });

  let run = 0;
  async function render(pr) {
    const id = ++run;
    ui.showLoading();
    try {
      const result = await resolve(pr);
      if (id !== run) return;
      save(sessionStorage, LIST_KEY, result.snap);
      ui.showResult(result);
    } catch (error) {
      if (id === run) ui.showError(error);
    }
  }

  function applySettings(changed) {
    const pr = parsePr(location.pathname);
    if (!pr) return;
    sync();
    if (changed !== "position") render(pr);
  }

  function onKey(event) {
    if (event.defaultPrevented || event.repeat || event.metaKey || !ui.host.isConnected) return;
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
    if (!document.body) return;
    const pr = parsePr(location.pathname);
    const current = pr && pr.path + pr.tab;
    if (pr) ui.attach();
    else ui.detach();
    if (current === shown) return;
    shown = current;
    if (!pr) return;
    markVisited(pr);
    render(pr);
  }

  for (const type of ["click", "auxclick", "contextmenu"]) {
    window.addEventListener(type, captureList, true);
  }
  window.addEventListener("keydown", onKey);
  window.addEventListener("storage", (event) => {
    if (event.key === VISITED_KEY) visited = new Set(load(localStorage, VISITED_KEY));
    if (event.key !== SETTINGS_KEY) return;
    settings = { ...DEFAULTS, ...load(localStorage, SETTINGS_KEY) };
    applySettings();
  });
  setInterval(sync, 300);
  sync();
})();
