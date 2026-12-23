// The bar itself, and where it and its three panels go on the page.
import { repoTabs } from "../github";
import { type ListItem, parsePr, position } from "../list";
import { h, icon, isOpen } from "./dom";
import { createListPanel } from "./list-panel";
import { createPreview } from "./preview";
import { createSettingsPanel } from "./settings-panel";
import css from "./styles.css?inline";
import type { Actions, View } from "./view";

const PANEL_MAX_HEIGHT = 560;
const EDGE = 16; // Space kept between a panel and the side of the window.
const GAP = 8; // Space between the bar and a panel.
const TAB_BAR_HEIGHT = 28; // Matches the "top" position in styles.css.

export function createBar(actions: Actions) {
  let view: View | null = null; // Null until the list has loaded.

  const prev = h("a", { id: "prev" }, icon("left"), "Prev");
  const middle = h("button", { id: "middle", type: "button", popovertarget: "list" });
  const next = h("a", { id: "next" }, "Next", icon("right"));
  const retry = h("button", { id: "retry", type: "button", hidden: true }, "Retry");
  const cog = h(
    "button",
    {
      id: "cog",
      type: "button",
      popovertarget: "settings",
      "aria-label": "PR Paginator settings",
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
    [settings, 320],
  ]);

  const host = h("div", { id: "pr-paginator" });
  host
    .attachShadow({ mode: "open" })
    .append(h("style", {}, css), bar, preview.panel, list, settings);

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

  // The bar sits over the empty end of GitHub's tab bar instead of inside it,
  // because React owns that element and may rebuild it at any time.
  function placeOverTabs(): boolean {
    const tabs = repoTabs();
    if (!tabs) return false;
    const box = tabs.getBoundingClientRect();
    const edges = [...tabs.querySelectorAll<HTMLElement>("a, button")]
      .filter((el) => el.offsetWidth)
      .map((el) => el.getBoundingClientRect().right);
    if (box.right - Math.max(0, ...edges) < (bar.offsetWidth || 300) + 40) return false;
    const top = box.top + scrollY + (box.height - TAB_BAR_HEIGHT) / 2;
    const right = document.documentElement.clientWidth - box.right + EDGE;
    host.style.setProperty("--top", `${top}px`);
    host.style.setProperty("--right", `${right}px`);
    return true;
  }

  // Called often: GitHub may rebuild or resize the page at any time.
  function attach() {
    if (!host.isConnected) document.documentElement.append(host);
    let where = actions.getSettings().position;
    if (where === "top" && !placeOverTabs()) where = "bottom-center";
    if (host.getAttribute("position") === where) return;
    host.setAttribute("position", where);
    preview.close();
    for (const panel of [list, settings]) if (isOpen(panel)) placePanel(panel);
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
      link.title = title;
      return;
    }
    link.setAttribute("href", item.path + (view?.pr.tab ?? ""));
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
    middle.replaceChildren(
      name,
      place ? h("span", { class: "muted" }, `${place.at} of ${place.of}`) : "",
      icon("down"),
    );
    middle.title = "See the list Prev and Next follow";
  }

  function showError(error: unknown) {
    middle.replaceChildren("Couldn't load the list");
    middle.title = error instanceof Error ? error.message : String(error);
    retry.hidden = false;
  }

  return { host, prev, next, attach, detach, showLoading, showResult, showError };
}
