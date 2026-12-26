// The panel that compares the pull requests on either side.
import { fetchPreview, type Preview, parseHtml } from "../github";
import { type ListItem, parsePr, position } from "../list";
import { copyFormatting, h, icon, isOpen } from "./dom";
import { type Actions, STATE_NAMES, type View } from "./view";

export type Side = "prev" | "next";

interface Card {
  side: Side;
  item: ListItem | null;
  data?: Preview;
  failed?: boolean;
}

const OPEN_DELAY = 300;
const CLOSE_DELAY = 250;

function drawBody({ data, failed }: Card): HTMLElement {
  const body = h("div", { class: "body" });
  if (data?.bodyHtml) copyFormatting(parseHtml(data.bodyHtml).body, body);
  else if (data) body.append(data.excerpt ?? "No description provided.");
  else body.append(failed ? "Couldn't load the preview." : "Loading preview…");
  return body;
}

function drawCard(card: Card, active: boolean, view: View, visited: boolean): HTMLElement {
  const { side, item, data } = card;
  const label = side === "prev" ? "Previous" : "Next";
  const props = { class: `card${active ? " active" : ""}` };
  const pr = item && parsePr(item.path);
  if (!pr) {
    const edge = side === "prev" ? "start" : "end";
    const text = `${label}: you're at the ${edge} of the list.`;
    return h("section", props, h("p", { class: "muted" }, text));
  }
  const state = data?.state ?? item.state ?? "open";
  const { added, deleted } = data ?? {};
  const page = position(view.snap, pr)?.at;
  return h(
    "section",
    props,
    h("p", { class: "where" }, h("b", {}, label), ` ${pr.repo}#${pr.number}`),
    h("h3", {}, h("a", { href: item.path + view.pr.tab }, item.title)),
    h(
      "div",
      { class: "row" },
      h("span", { class: `state ${state}` }, icon(state), STATE_NAMES[state]),
      item.author && h("span", { class: "muted" }, `by ${item.author}`),
      added !== undefined && h("span", { class: "added" }, `+${added.toLocaleString()}`),
      deleted !== undefined && h("span", { class: "deleted" }, `−${deleted.toLocaleString()}`),
      visited && h("span", { class: "seen-note" }, icon("tick"), "Seen"),
    ),
    data?.base &&
      data.head &&
      h("div", { class: "branches" }, h("code", {}, data.base), " ← ", h("code", {}, data.head)),
    data?.review && h("p", { class: "muted" }, data.review),
    drawBody(card),
    page !== undefined && h("p", { class: "folio" }, String(page)),
  );
}

interface PreviewOptions {
  actions: Actions;
  links: Record<Side, HTMLAnchorElement>;
  getView(): View | null;
  /** True while something else is open that a preview would cover. */
  isBlocked(): boolean;
  place(): void;
}

export function createPreview({ actions, links, getView, isBlocked, place }: PreviewOptions) {
  const panel = h("div", { id: "preview", popover: "manual" });
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Goes up on every open and close, so late responses know they are too late.
  let run = 0;

  function schedule(fn: () => void, delay: number) {
    clearTimeout(timer);
    timer = setTimeout(fn, delay);
  }

  function close() {
    clearTimeout(timer);
    run++;
    if (isOpen(panel)) panel.hidePopover();
  }

  function open(active: Side) {
    const view = getView();
    if (!view || !actions.getSettings().previews || isBlocked()) return;
    const id = ++run;
    const cards: Card[] = [
      { side: "prev", item: view.prev },
      { side: "next", item: view.next },
    ];
    const draw = () => {
      if (id !== run) return;
      panel.replaceChildren(
        ...cards.map((card) =>
          drawCard(
            card,
            card.side === active,
            view,
            card.item !== null && actions.isVisited(card.item.path),
          ),
        ),
      );
    };
    for (const card of cards) {
      if (!card.item) continue;
      fetchPreview(card.item.path)
        .then(
          (data) => {
            card.data = data;
          },
          () => {
            card.failed = true;
          },
        )
        .then(draw);
    }
    draw();
    place();
    if (!isOpen(panel)) panel.showPopover();
  }

  for (const side of ["prev", "next"] as const) {
    const link = links[side];
    link.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "touch") return;
      // Switching sides while the preview is open should feel immediate.
      schedule(() => open(side), isOpen(panel) ? 0 : OPEN_DELAY);
    });
    link.addEventListener("pointerleave", () => schedule(close, CLOSE_DELAY));
    link.addEventListener("focus", () => {
      if (link.matches(":focus-visible")) open(side);
    });
    link.addEventListener("blur", () => schedule(close, CLOSE_DELAY));
  }
  panel.addEventListener("pointerenter", () => clearTimeout(timer));
  panel.addEventListener("pointerleave", () => schedule(close, CLOSE_DELAY));
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });

  return { panel, close };
}
