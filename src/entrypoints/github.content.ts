// Connects the page, the list logic, storage and the bar.
import { defineContentScript } from "wxt/utils/define-content-script";
import { fetchPage, readItems } from "../github";
import {
  defaultSnapshot,
  indexOf,
  isListPath,
  type ListItem,
  neighbors,
  type PullRequest,
  parsePr,
  type Snapshot,
} from "../list";
import {
  loadSharedList,
  loadTabList,
  openMemory,
  type SettingName,
  type Settings,
  saveSharedList,
  saveTabList,
} from "../storage";
import { createBar } from "../ui/bar";
import type { View } from "../ui/view";

const SYNC_INTERVAL = 300;
/** The settings that change what the bar says. The rest only change how it looks. */
const CONTENT_SETTINGS: ReadonlySet<SettingName> = new Set([
  "previews",
  "skipDrafts",
  "includeClosed",
]);

/** Remembers the list when a PR in it is clicked. */
function captureList(event: Event) {
  if (!isListPath(location.pathname)) return;
  const link = event.composedPath().find((el) => el instanceof HTMLAnchorElement);
  const pr = link?.origin === location.origin ? parsePr(link.pathname) : null;
  if (!pr) return;
  const url = new URL(location.href);
  const page = Number(url.searchParams.get("page")) || 1;
  url.searchParams.delete("page");
  const snap: Snapshot = {
    listUrl: url.pathname + url.search,
    first: page,
    last: page,
    items: readItems(document),
    start: page === 1,
    end: false,
  };
  if (indexOf(snap, pr.path) < 0) return;
  saveTabList(snap);
  void saveSharedList(snap);
}

async function resolveView(pr: PullRequest, settings: Settings): Promise<View> {
  const { includeClosed, skipDrafts } = settings;
  const covers = (snap: Snapshot | null) =>
    snap !== null &&
    indexOf(snap, pr.path) >= 0 &&
    (!snap.byNumber || Boolean(snap.closed) === includeClosed);

  let snap = loadTabList();
  if (!covers(snap)) snap = await loadSharedList();
  if (!snap || !covers(snap)) snap = await defaultSnapshot(pr, fetchPage, includeClosed);
  const skip = (item: ListItem) => skipDrafts && item.state === "draft";
  const found = await neighbors(snap, pr, fetchPage, skip);
  return { pr, snap, prev: found?.prev ?? null, next: found?.next ?? null };
}

async function start() {
  const memory = await openMemory((changed) => {
    const pr = parsePr(location.pathname);
    if (!pr) return;
    sync();
    if (changed.some((name) => CONTENT_SETTINGS.has(name))) void render(pr);
  });

  const bar = createBar({
    getSettings: () => memory.settings,
    onSettings: (changes) => void memory.set(changes),
    isVisited: memory.isVisited,
    onClearVisited: () => void memory.clearVisited(),
    onRetry() {
      const pr = parsePr(location.pathname);
      if (pr) void render(pr);
    },
  });

  // Goes up on every render, so a slow one can tell that it has been replaced.
  let run = 0;
  async function render(pr: PullRequest) {
    const id = ++run;
    bar.showLoading();
    try {
      const view = await resolveView(pr, memory.settings);
      if (id !== run) return;
      saveTabList(view.snap);
      bar.showResult(view);
    } catch (error) {
      if (id === run) bar.showError(error);
    }
  }

  // GitHub changes pages without reloading, in several different ways, so
  // watching the URL is the only signal that covers all of them.
  let shown: string | null = null;
  function sync() {
    if (!document.body) return;
    const pr = parsePr(location.pathname);
    const current = pr && pr.path + pr.tab;
    if (pr) bar.attach();
    else bar.detach();
    if (current === shown) return;
    shown = current;
    if (!pr) return;
    void memory.markVisited(pr.path);
    void render(pr);
  }

  window.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.repeat || event.metaKey || !bar.host.isConnected) return;
    // AltGr reports as ctrl+alt, and many layouts need it to type brackets.
    if ((event.ctrlKey || event.altKey) && !event.getModifierState("AltGraph")) return;
    const target = event.composedPath()[0];
    if (target instanceof HTMLElement) {
      if (target.isContentEditable || target.closest("input, textarea, select")) return;
    }
    const link = event.key === "[" ? bar.prev : event.key === "]" ? bar.next : null;
    if (link?.hasAttribute("href")) link.click();
  });
  setInterval(sync, SYNC_INTERVAL);
  sync();
}

export default defineContentScript({
  matches: ["https://github.com/*"],
  runAt: "document_start",
  main() {
    // First, and without waiting for storage, so that no click is missed.
    for (const type of ["click", "auxclick", "contextmenu"]) {
      window.addEventListener(type, captureList, true);
    }
    void start();
  },
});
