// What the extension remembers, and where:
//   extension storage   settings, visited marks, and the list for PRs opened in a new tab
//   sessionStorage      the list this tab is following, gone when the tab closes
import { browser } from "wxt/browser";
import type { Snapshot } from "./list";

export const POSITIONS = ["bottom-left", "bottom-center", "bottom-right", "top"] as const;
export type Position = (typeof POSITIONS)[number];

export interface Settings {
  position: Position;
  previews: boolean;
  skipDrafts: boolean;
  includeClosed: boolean;
}

const DEFAULTS: Settings = {
  position: "bottom-center",
  previews: true,
  skipDrafts: false,
  includeClosed: false,
};

const TAB_LIST_KEY = "pr-paginator:list";
const LIST_KEY = "list";
const SETTINGS_KEY = "settings";
// Each visited PR has its own key, so tabs opened together can't overwrite
// each other's marks.
const VISITED_PREFIX = "visited:";
const MAX_VISITED = 2000;
const SHARED_TTL = 12 * 60 * 60 * 1000;

const visitedKey = (path: string) => VISITED_PREFIX + path.toLowerCase();

// --- Lists -------------------------------------------------------------------

export function loadTabList(): Snapshot | null {
  try {
    return JSON.parse(sessionStorage.getItem(TAB_LIST_KEY) ?? "null");
  } catch {
    return null;
  }
}

export function saveTabList(snap: Snapshot): void {
  try {
    sessionStorage.setItem(TAB_LIST_KEY, JSON.stringify(snap));
  } catch {
    // Storage full or blocked: navigation still works, only without the cache.
  }
}

/** The list last clicked in any tab, for PRs opened in a new one. */
export async function loadSharedList(): Promise<Snapshot | null> {
  const stored = await browser.storage.local.get(LIST_KEY);
  const shared = stored[LIST_KEY] as { snap: Snapshot; savedAt: number } | undefined;
  return shared && Date.now() - shared.savedAt < SHARED_TTL ? shared.snap : null;
}

export async function saveSharedList(snap: Snapshot): Promise<void> {
  await browser.storage.local.set({ [LIST_KEY]: { snap, savedAt: Date.now() } });
}

// --- Settings and visited marks ----------------------------------------------

export interface Memory {
  readonly settings: Settings;
  set<K extends keyof Settings>(name: K, value: Settings[K]): Promise<void>;
  isVisited(path: string): boolean;
  markVisited(path: string): Promise<void>;
  clearVisited(): Promise<void>;
}

/** Keeps settings and visited marks in memory, in step with every other tab. */
export async function openMemory(onSettingsChanged: () => void): Promise<Memory> {
  let settings = DEFAULTS;
  const visited = new Map<string, number>();

  browser.storage.local.onChanged.addListener((changes) => {
    for (const [key, { newValue }] of Object.entries(changes)) {
      if (!key.startsWith(VISITED_PREFIX)) continue;
      if (newValue === undefined) visited.delete(key);
      else visited.set(key, newValue as number);
    }
    const change = changes[SETTINGS_KEY];
    if (!change) return;
    const updated = { ...DEFAULTS, ...(change.newValue as Partial<Settings> | undefined) };
    // This tab's own changes come back here too, already applied.
    if (JSON.stringify(updated) === JSON.stringify(settings)) return;
    settings = updated;
    onSettingsChanged();
  });

  const stored = await browser.storage.local.get(null);
  settings = { ...DEFAULTS, ...(stored[SETTINGS_KEY] as Partial<Settings> | undefined) };
  for (const [key, at] of Object.entries(stored)) {
    if (key.startsWith(VISITED_PREFIX)) visited.set(key, at as number);
  }

  return {
    get settings() {
      return settings;
    },
    async set(name, value) {
      settings = { ...settings, [name]: value };
      await browser.storage.local.set({ [SETTINGS_KEY]: settings });
    },
    isVisited: (path) => visited.has(visitedKey(path)),
    async markVisited(path) {
      const key = visitedKey(path);
      const at = Date.now();
      visited.set(key, at);
      await browser.storage.local.set({ [key]: at });
      if (visited.size <= MAX_VISITED) return;
      const newestFirst = [...visited].sort((a, b) => b[1] - a[1]);
      const old = newestFirst.slice(MAX_VISITED).map(([oldKey]) => oldKey);
      for (const oldKey of old) visited.delete(oldKey);
      await browser.storage.local.remove(old);
    },
    async clearVisited() {
      const keys = [...visited.keys()];
      visited.clear();
      await browser.storage.local.remove(keys);
    },
  };
}
