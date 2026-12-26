// A stand-in for github.com with made-up pull requests. The browser tests
// run the real extension against it.
//
// The attributes the extension reads (see src/github.ts) are copied from GitHub's
// own pages, last checked in December 2026. If GitHub changes, update these too.
type State = "open" | "draft" | "merged" | "closed";
type Pull = [number: number, title: string, author: string, state: State];

const PAGE_SIZE = 25;

export const REPO = "/tidewater/harbor-app";
/** Has enough open pull requests to fill three pages: 60 down to 1. */
export const BIG_REPO = "/tidewater/charts";

const REPOS: Record<string, Pull[]> = {
  [REPO]: [
    [412, "Show tide times in the visitor's own time zone", "lena-m", "open"],
    [409, "Retry failed berth payments once", "tomasz-k", "open"],
    [405, "Move the booking form to its own page", "priya-n", "draft"],
    [401, "Cache the harbor map between visits", "sam-o", "open"],
    [398, "Let guests change a booking without signing in", "priya-n", "open"],
    [397, "Try a darker map", "sam-o", "closed"],
    [396, "Send the arrival reminder a day earlier", "lena-m", "open"],
    [391, "Fix the calendar skipping the last day of the month", "tomasz-k", "open"],
    [390, "Show prices with tax", "lena-m", "merged"],
    [388, "Add French and Portuguese", "sam-o", "open"],
    [384, "Remove the old pricing table", "lena-m", "draft"],
    [380, "Speed up search on slow connections", "priya-n", "open"],
    [377, "Explain why a berth is unavailable", "tomasz-k", "open"],
    [371, "Update the cancellation email", "sam-o", "open"],
  ],
  [BIG_REPO]: Array.from({ length: 60 }, (_, i) => [60 - i, `Chart ${60 - i}`, "sam-o", "open"]),
};

export const CURRENT = 398;
export const ORIGIN = "https://github.com";
export const LIST = `${ORIGIN}${REPO}/pulls?q=${encodeURIComponent("is:open review-requested:@me")}`;

interface Preview {
  head: string;
  added: number;
  deleted: number;
  review: string;
  body: string;
}

const PREVIEWS: Record<string, Preview> = {
  401: {
    head: "map-cache",
    added: 86,
    deleted: 31,
    review: "Review required",
    body: "<p>The map was downloaded again on every visit. It is now kept for a day.</p><ul><li>Clears when a berth changes</li><li>Falls back to the network if the saved copy is broken</li></ul>",
  },
  396: {
    head: "earlier-reminder",
    added: 24,
    deleted: 9,
    review: "1 approval",
    body: "<p>Guests asked for more notice, so the reminder now goes out 48 hours before arrival instead of 24.</p><p>Bookings made less than two days ahead get it straight away.</p>",
  },
  // A description that tries to get its own markup into the page.
  409: {
    head: "retry-payments",
    added: 1204,
    deleted: 0,
    review: "Changes requested",
    body: '<h2 onclick="alert(1)">Why</h2><p class="x">Banks <a href="https://example.com">time out</a>.</p><img src="x" onerror="document.title=\'hacked\'"><script>document.title="hacked"</script>',
  },
};

const page = (
  body: string,
) => `<!doctype html><html lang="en" data-color-mode="light" data-light-theme="light" data-dark-theme="dark"><meta charset="utf-8"><title>Demo</title><style>
  body { margin: 0; font: 14px/20px -apple-system, "Segoe UI", sans-serif; color: #1f2328; background: #fff; }
  nav { display: flex; gap: 24px; padding: 14px 24px; background: #f6f8fa; border-bottom: 1px solid #d1d9e0; }
  nav b { box-shadow: 0 16px 0 -14px #59636e; }
  main { padding: 20px 24px; }
  h1 { margin: 0 0 14px; font-size: 24px; line-height: 30px; font-weight: 600; }
  h1 span { color: #59636e; font-weight: 400; }
</style>${body}`;

const NAV = `<nav aria-label="Repository"><a>Code</a><a>Issues</a><b>Pull requests</b></nav>`;

const pullPage = ([number, title]: Pull) =>
  page(`${NAV}<main><h1>${title} <span>#${number}</span></h1>
  <textarea aria-label="Comment"></textarea></main>`);

const ICONS: Record<State, string> = {
  open: "octicon-git-pull-request",
  draft: "octicon-git-pull-request-draft",
  closed: "octicon-git-pull-request-closed",
  merged: "octicon-git-merge",
};

function listPage(repo: string, pulls: Pull[], url: URL): string {
  const number = Number(url.searchParams.get("page") ?? 1);
  const rows = pulls.slice((number - 1) * PAGE_SIZE, number * PAGE_SIZE).map(
    ([id, title, author, state]) => `<li>
      <h3><a href="${ORIGIN}${repo}/pull/${id}" data-testid="listitem-title-link"><span><span>${title}</span></span></a></h3>
      <svg class="octicon ${ICONS[state]}" width="16" height="16"></svg>
      <span>#<!-- -->${id}</span>
      <a data-testid="author-filter-link" href="${repo}/pulls?q=author%3A${author}">${author}</a></li>`,
  );
  const links = Array.from({ length: Math.ceil(pulls.length / PAGE_SIZE) }, (_, i) => {
    const link = new URL(url);
    link.searchParams.set("page", String(i + 1));
    return `<a href="${link.pathname}${link.search}">${i + 1}</a>`;
  });
  const data = { payload: { repoPullsDashboardContentRoute: { totalCount: pulls.length } } };
  return page(`${NAV}<main><ul>${rows.join("")}</ul>${links.join(" ")}</main>
    <script type="application/json" data-target="react-app.embeddedData">${JSON.stringify(data)}</script>`);
}

const hovercard = (state: State, { head, review }: Preview) => `
  <span class="State" title="Status: ${state}"></span>
  <span class="commit-ref">main</span><span class="commit-ref">${head}</span>
  <div><span class="hovercard-icon"></span><span class="lh-condensed">${review}</span></div>`;

/** The response for a URL, in the form Playwright's `route.fulfill` takes. */
export function respond(address: string) {
  const url = new URL(address);
  const html = (body: string) => ({ contentType: "text/html", body });
  const missing = { status: 404, body: "" };
  const [, repo = "", kind, id, rest] =
    /^(\/[^/]+\/[^/]+)\/(pulls|pull)(?:\/(\d+)(?:\/(.+))?)?$/.exec(url.pathname) ?? [];
  const pulls = REPOS[repo];
  if (!pulls) return missing;
  if (kind === "pulls") {
    const all = !url.searchParams.get("q")?.includes("is:open");
    const shown = pulls.filter(([, , , state]) => all || state === "open" || state === "draft");
    return html(listPage(repo, shown, url));
  }
  const pull = pulls.find(([number]) => number === Number(id));
  if (!pull) return missing;
  if (!rest || rest === "changes") return html(pullPage(pull));
  const preview = repo === REPO && PREVIEWS[id ?? ""];
  if (!preview) return missing;
  if (rest === "hovercard") return html(hovercard(pull[3], preview));
  if (rest === "page_data/description") return { json: { bodyHtml: preview.body } };
  if (rest === "page_data/diffstat") {
    return { json: { diffstat: { linesAdded: preview.added, linesDeleted: preview.deleted } } };
  }
  return missing;
}
