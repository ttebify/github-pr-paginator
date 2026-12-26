// Everything that depends on GitHub's markup and internal URLs. If GitHub
// changes and the extension stops working, the fix is most likely here.
import { type ListItem, type ListPage, parsePr, type State, unique } from "./list";

export interface Preview {
  state?: State;
  base?: string;
  head?: string;
  excerpt?: string;
  review?: string;
  /** The description as GitHub rendered it. Never insert it into the page as it is. */
  bodyHtml?: string;
  added?: number;
  deleted?: number;
}

const PREVIEW_TTL = 5 * 60 * 1000;
const STATES: ReadonlySet<string> = new Set<State>(["open", "draft", "merged", "closed"]);

const isState = (value: string | undefined): value is State => STATES.has(value ?? "");
const hrefOf = (a: Element) => new URL(a.getAttribute("href") ?? "", location.origin);
export const parseHtml = (html: string) => new DOMParser().parseFromString(html, "text/html");

function stateOf(row: Element | null): State {
  const icon = row?.querySelector('svg[class*="octicon-git-"]')?.getAttribute("class") ?? "";
  if (icon.includes("draft")) return "draft";
  if (icon.includes("closed")) return "closed";
  if (icon.includes("merge")) return "merged";
  return "open";
}

export function readItems(doc: Document): ListItem[] {
  // The second selector is GitHub's older list markup.
  const links = doc.querySelectorAll(
    'a[data-testid="listitem-title-link"], a[id^="issue_"][id$="_link"]',
  );
  const items: ListItem[] = [];
  for (const a of links) {
    const pr = parsePr(hrefOf(a).pathname);
    if (!pr) continue;
    const row = a.closest("li, .js-issue-row");
    const author = row?.querySelector('[data-testid="author-filter-link"]')?.textContent.trim();
    items.push({ path: pr.path, title: a.textContent.trim(), state: stateOf(row), author });
  }
  return unique(items);
}

function readTotal(doc: Document): number | undefined {
  try {
    const json = doc.querySelector('script[data-target="react-app.embeddedData"]')?.textContent;
    const total = JSON.parse(json ?? "").payload.repoPullsDashboardContentRoute.totalCount;
    return typeof total === "number" ? total : undefined;
  } catch {
    return undefined;
  }
}

export function readPage(doc: Document): ListPage {
  const pages = [...doc.querySelectorAll('a[href*="page="]')].map((a) =>
    Number(hrefOf(a).searchParams.get("page")),
  );
  return {
    items: readItems(doc),
    maxPage: Math.max(1, ...pages.filter(Boolean)),
    total: readTotal(doc),
  };
}

// Takes a full URL, so nothing depends on how a browser resolves relative ones in
// a content script.
async function get(url: URL, headers: Record<string, string>): Promise<Response> {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
  return res;
}

export async function fetchPage(listUrl: string, page: number): Promise<ListPage> {
  const url = new URL(listUrl, location.origin);
  url.searchParams.set("page", String(page));
  const res = await get(url, { Accept: "text/html" });
  return readPage(parseHtml(await res.text()));
}

// --- Previews ----------------------------------------------------------------
// These are the small requests GitHub's own hover cards and PR pages make.

const getInternal = (path: string, accept: string) =>
  get(new URL(path, location.origin), { Accept: accept, "X-Requested-With": "XMLHttpRequest" });

const getJson = async (path: string) => (await getInternal(path, "application/json")).json();

async function fetchHovercard(path: string): Promise<Preview> {
  const res = await getInternal(`${path}/hovercard`, "text/html");
  const doc = parseHtml(await res.text());
  const text = (el: Element | null | undefined) =>
    el?.textContent.replace(/\s+/g, " ").trim() || undefined;
  const status = doc.querySelector(".State")?.getAttribute("title");
  const state = status?.replace("Status: ", "").toLowerCase();
  const [base, head] = doc.querySelectorAll(".commit-ref");
  return {
    state: isState(state) ? state : undefined,
    base: text(base),
    head: text(head),
    excerpt: text(doc.querySelector("p")),
    review: text(doc.querySelector(".hovercard-icon + .lh-condensed")),
  };
}

async function loadPreview(path: string): Promise<Preview> {
  const [card, description, diff] = await Promise.allSettled([
    fetchHovercard(path),
    getJson(`${path}/page_data/description`) as Promise<{ bodyHtml?: string }>,
    getJson(`${path}/page_data/diffstat`) as Promise<{
      diffstat?: { linesAdded?: number; linesDeleted?: number };
    }>,
  ]);
  // Any one of them is enough to show something useful.
  if (
    card.status === "rejected" &&
    description.status === "rejected" &&
    diff.status === "rejected"
  ) {
    throw card.reason;
  }
  const diffstat = diff.status === "fulfilled" ? diff.value.diffstat : undefined;
  return {
    ...(card.status === "fulfilled" && card.value),
    bodyHtml: description.status === "fulfilled" ? description.value.bodyHtml : undefined,
    added: diffstat?.linesAdded,
    deleted: diffstat?.linesDeleted,
  };
}

const cache = new Map<string, { at: number; promise: Promise<Preview> }>();

export function fetchPreview(path: string): Promise<Preview> {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < PREVIEW_TTL) return hit.promise;
  const promise = loadPreview(path);
  cache.set(path, { at: Date.now(), promise });
  promise.catch(() => cache.delete(path));
  return promise;
}

export type Theme = "light" | "dark" | "dimmed";

/** The kind of GitHub theme in use. Its colors come from GitHub's own CSS variables. */
export function pageTheme(): Theme {
  const { colorMode, lightTheme, darkTheme } = document.documentElement.dataset;
  const dark =
    colorMode === "dark" ||
    (colorMode === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  // People can pick any theme for day or night, so the name decides.
  const name = (dark ? darkTheme : lightTheme) ?? "light";
  if (name.startsWith("dark_dimmed")) return "dimmed";
  return name.startsWith("dark") ? "dark" : "light";
}

/** The row with Code, Issues, Pull requests and so on. */
export const repoTabs = () => document.querySelector('nav[aria-label="Repository"]');
