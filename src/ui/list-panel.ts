// The panel that shows the whole list.
import { type ListItem, parsePr, samePath } from "../list";
import { h, icon } from "./dom";
import { type Actions, STATE_NAMES, type View } from "./view";

function explain({ pr, snap }: View): { title: string; text: string } {
  if (!snap.byNumber) {
    return {
      title: "Your list",
      text: "Prev and Next follow the list you opened this pull request from, with the same filters and order.",
    };
  }
  return {
    title: `${snap.closed ? "All pull requests" : "Open pull requests"} in ${pr.repo}`,
    text: "You didn't open this pull request from a list, so Prev and Next follow the repository's, newest first. To follow your own list, open a pull request from any filtered GitHub list.",
  };
}

function drawItem(item: ListItem, view: View, visited: boolean): HTMLElement {
  const { repo, number } = parsePr(item.path) ?? view.pr;
  const state = item.state ?? "open";
  const current = samePath(item.path, view.pr.path);
  const by = item.author ? ` by ${item.author}` : "";
  return h(
    "a",
    { href: item.path + view.pr.tab, "aria-current": current && "page" },
    h("span", { class: `icon ${state}`, title: STATE_NAMES[state] }, icon(state)),
    h("span", { class: "title" }, item.title),
    visited && !current ? h("span", { class: "muted", title: "Seen" }, icon("check")) : h("span"),
    h("span", { class: "meta muted" }, `${repo}#${number}${by}`),
  );
}

export function createListPanel(
  actions: Actions,
  getView: () => View | null,
  onOpen: () => void,
): HTMLElement {
  const panel = h("div", { id: "list", popover: "auto" });

  function draw() {
    const view = getView();
    if (!view) {
      panel.replaceChildren(h("header", {}, "Loading…"));
      return;
    }
    const { title, text } = explain(view);
    const { items, listUrl } = view.snap;
    const query = new URL(listUrl, location.origin).searchParams.get("q");
    panel.replaceChildren(
      h(
        "header",
        {},
        h("h2", {}, title),
        h("p", { class: "muted" }, text),
        query && h("p", {}, h("code", {}, query)),
        h("a", { class: "link", href: listUrl }, "Open this list on GitHub"),
      ),
      h(
        "div",
        { class: "items" },
        ...items.map((item) => drawItem(item, view, actions.isVisited(item.path))),
      ),
    );
  }

  panel.addEventListener("beforetoggle", (event) => {
    if (event.newState !== "open") return;
    draw();
    onOpen();
  });
  panel.addEventListener("toggle", (event) => {
    if (event.newState !== "open") return;
    const items = panel.querySelector<HTMLElement>(".items");
    const current = panel.querySelector<HTMLElement>("[aria-current]");
    if (items && current) items.scrollTop = current.offsetTop - items.clientHeight / 2;
  });

  return panel;
}
