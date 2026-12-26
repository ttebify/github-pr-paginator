// The bar itself, and where it and its three panels go on the page.
import { repoTabs } from "../github";
import { type ListItem, parsePr, position } from "../list";
import { h, icon, isOpen } from "./dom";
import { createListPanel } from "./list-panel";
import { applyLook, createHost } from "./look";
import { createPreview } from "./preview";
import { createSettingsPanel } from "./settings-panel";
import type { Actions, View } from "./view";

const PANEL_MAX_HEIGHT = 560;
const EDGE = 16; // Space kept between a panel and the side of the window.
const GAP = 8; // Space between the bar and a panel.
const TAB_BAR_HEIGHT = 28; // The small size in styles.css.
const TAB_BAR_ROOM = 300; // About as wide as the small bar gets.

export function createBar(actions: Actions) {
  let view: View | null = null; // Null until the list has loaded.

  // The Keys look shows the key and hides the rest.
  const prev = h(
    "a",
    { id: "prev", class: "end", role: "link", "aria-label": "Previous pull request, [ key" },
    icon("left"),
    h("span", {}, "Prev"),
    h("span", { class: "key" }, "["),
  );
  const middle = h("button", {
    id: "middle",
    class: "middle",
    type: "button",
    popovertarget: "list",
  });
  const next = h(
    "a",
    { id: "next", class: "end", role: "link", "aria-label": "Next pull request, ] key" },
    h("span", {}, "Next"),
    icon("right"),
    h("span", { class: "key" }, "]"),
  );
  const retry = h("button", { id: "retry", type: "button", hidden: true }, "Retry");
  const cog = h(
    "button",
    {
      id: "cog",
      type: "button",
      popovertarget: "settings",
      "aria-label": "Page Right settings",
    },
    icon("gear"),
  );
  const label = "Move between pull requests";
  const bar = h("nav", { class: "bar", "aria-label": label }, prev, middle, next, retry, cog);
  retry.addEventListener("click", () => actions.onRetry());

  const list = createListPanel(
    actions,
    () => view,
    () => {
      preview.close();
      placePanel(list);
    },
  );
  const settings = createSettingsPanel(actions, () => {
    preview.close();
    placePanel(settings);
  });
  const preview = createPreview({
    actions,
    links: { prev, next },
    getView: () => view,
    isBlocked: () => isOpen(list) || isOpen(settings),
    place: () => placePanel(preview.panel),
  });
  const WIDTHS = new Map([
    [preview.panel, 760],
    [list, 420],
    [settings, 340],
  ]);
  const panels = [...WIDTHS.keys()];

  const host = createHost({ id: "page-right" }, bar, ...panels);

  for (const panel of panels) {
    panel.addEventListener("toggle", () => {
      middle.classList.toggle("on", isOpen(list));
      cog.classList.toggle("on", isOpen(settings));
      // Keeps the Folio look unfolded.
      bar.classList.toggle("open", panels.some(isOpen));
    });
  }

  // --- Placement -------------------------------------------------------------

  // Opens the panel away from the nearest screen edge, lined up with the bar.
  function placePanel(panel: HTMLElement) {
    const box = bar.getBoundingClientRect();
    const width = Math.min(WIDTHS.get(panel) ?? 0, innerWidth - 2 * EDGE);
    const wanted = panel === settings ? box.right - width : (box.left + box.right - width) / 2;
    const above = box.top > innerHeight / 2;
    const room = (above ? box.top : innerHeight - box.bottom) - GAP - EDGE;
    Object.assign(panel.style, {
      width: `${width}px`,
      left: `${Math.max(EDGE, Math.min(wanted, innerWidth - width - EDGE))}px`,
      right: "auto",
      top: above ? "auto" : `${box.bottom + GAP}px`,
      bottom: above ? `${innerHeight - box.top + GAP}px` : "auto",
      maxHeight: `${Math.min(PANEL_MAX_HEIGHT, room)}px`,
    });
  }

  function placeOpenPanels() {
    for (const panel of panels) if (isOpen(panel)) placePanel(panel);
  }

  // Changing the look or size resizes the bar while the settings are open.
  new ResizeObserver(placeOpenPanels).observe(bar);

  // The bar sits over the empty end of GitHub's tab bar instead of inside it,
  // because React owns that element and may rebuild it at any time.
  function placeOverTabs(): boolean {
    const tabs = repoTabs();
    if (!tabs) return false;
    const box = tabs.getBoundingClientRect();
    const edges = [...tabs.querySelectorAll<HTMLElement>("a, button")]
      .filter((el) => el.offsetWidth)
      .map((el) => el.getBoundingClientRect().right);
    // At least TAB_BAR_ROOM, or the Folio look would fit only while folded.
    const room = Math.max(bar.offsetWidth, TAB_BAR_ROOM) + 40;
    if (box.right - Math.max(0, ...edges) < room) return false;
    const top = box.top + scrollY + (box.height - TAB_BAR_HEIGHT) / 2;
    const right = document.documentElement.clientWidth - box.right + EDGE;
    host.style.setProperty("--top", `${top}px`);
    host.style.setProperty("--right", `${right}px`);
    return true;
  }

  // Called often: GitHub may rebuild or resize the page at any time.
  function attach() {
    if (!host.isConnected) document.documentElement.append(host);
    const settings = actions.getSettings();
    let where = settings.position;
    if (where === "top" && !placeOverTabs()) where = "bottom-center";
    applyLook(host, where === "top" ? { ...settings, size: "small" } : settings);
    if (host.getAttribute("position") === where) return;
    host.setAttribute("position", where);
    preview.close();
    placeOpenPanels();
  }

  function detach() {
    preview.close();
    host.remove();
  }

  // --- Contents --------------------------------------------------------------

  function setLink(link: HTMLAnchorElement, item: ListItem | null, key: string, title: string) {
    const pr = item && parsePr(item.path);
    if (!pr) {
      link.removeAttribute("href");
      link.setAttribute("aria-disabled", "true");
      link.title = title;
      return;
    }
    link.setAttribute("href", item.path + (view?.pr.tab ?? ""));
    link.removeAttribute("aria-disabled");
    // With previews on, a tooltip would only cover the same information.
    if (actions.getSettings().previews) link.removeAttribute("title");
    else link.title = `${item.title}\n${pr.repo}#${pr.number}  (press ${key})`;
  }

  function showLoading() {
    view = null;
    preview.close();
    if (isOpen(list)) list.hidePopover();
    setLink(prev, null, "[", "");
    setLink(next, null, "]", "");
    middle.replaceChildren("Loading…");
    middle.title = "";
    retry.hidden = true;
  }

  function showResult(result: View) {
    view = result;
    const { pr, snap } = result;
    setLink(prev, result.prev, "[", "Start of the list");
    setLink(next, result.next, "]", "End of the list");
    const name = !snap.byNumber ? "Your list" : snap.closed ? "All PRs" : "Open PRs";
    const place = position(snap, pr);
    const here = place && [
      h("span", { class: "name" }, name),
      h("span", { class: "place" }, h("mark", {}, String(place.at)), ` of ${place.of}`),
    ];
    // Some looks hide the name, so without a place it isn't marked as one.
    middle.replaceChildren(...(here ?? [name]), icon("down", "down"));
    middle.title = "See the list Prev and Next follow";
  }

  function showError(error: unknown) {
    middle.replaceChildren("Couldn't load the list");
    middle.title = error instanceof Error ? error.message : String(error);
    retry.hidden = false;
  }

  return { host, prev, next, attach, detach, showLoading, showResult, showError };
}
