// The bar and its three panels: preview, list and settings.
globalThis.PRPaginatorUI = (() => {
  const { parsePr, position } = globalThis.PRPaginator;
  const { fetchPreview, repoTabs, parseHtml } = globalThis.PRPaginatorGitHub;
  const ICONS = globalThis.PRPaginatorIcons;
  const STATES = { open: "Open", draft: "Draft", merged: "Merged", closed: "Closed" };
  const WIDTH = { preview: 760, list: 420, settings: 320 };

  const CSS = `
    :host { display: block; }
    * { box-sizing: border-box; }
    .bar, [popover] {
      font: 400 12px/18px -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif;
      color: var(--fgColor-default, #1f2328);
      border: 1px solid var(--borderColor-default, #d1d9e0);
    }
    .bar {
      position: fixed; z-index: 90; display: flex; height: 34px; overflow: hidden;
      font-weight: 500; white-space: nowrap; border-radius: 8px;
      background: var(--overlay-bgColor, #fff);
      box-shadow: var(--shadow-floating-small, 0 4px 12px rgb(0 0 0 / .2));
    }
    :host([position="bottom-left"]) .bar { bottom: 16px; left: 16px; }
    :host([position="bottom-center"]) .bar { bottom: 16px; left: 50%; translate: -50%; }
    :host([position="bottom-right"]) .bar { bottom: 16px; right: 16px; }
    :host([position="top"]) .bar {
      position: absolute; top: var(--top); right: var(--right); z-index: 30;
      height: 28px; border-radius: 6px;
      background: var(--button-default-bgColor-rest, #f6f8fa); box-shadow: none;
    }
    svg { width: 16px; height: 16px; fill: currentColor; flex: none; display: block; }
    a { color: inherit; text-decoration: none; }
    .bar > * {
      all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 4px;
      padding: 0 10px; cursor: pointer;
    }
    .bar > * + * { border-left: 1px solid var(--borderColor-default, #d1d9e0); }
    .bar > [href]:hover, .bar > button:hover { background: var(--bgColor-neutral-muted, #818b981f); }
    .bar > a:not([href]) { color: var(--fgColor-disabled, #818b98); cursor: default; }
    .bar > [hidden] { display: none; }
    :focus-visible { outline: 2px solid var(--focus-outlineColor, #0969da) !important; outline-offset: -2px; }
    .muted { color: var(--fgColor-muted, #59636e); }

    [popover] {
      position: fixed; margin: 0; padding: 0; overflow: auto; border-radius: 12px;
      background: var(--overlay-bgColor, #fff);
      box-shadow: var(--shadow-floating-large, 0 12px 32px rgb(0 0 0 / .25));
    }
    h2, h3, p { margin: 0; font-size: inherit; }
    header { padding: 12px 16px; border-bottom: 1px solid var(--borderColor-default, #d1d9e0); }
    header h2 { font-size: 14px; line-height: 20px; }
    code { font: 11px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; }

    #preview:popover-open { display: grid; grid-template-columns: 1fr 1fr; }
    .card { padding: 16px; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
    .card + .card { border-left: 1px solid var(--borderColor-default, #d1d9e0); }
    .card.active { background: var(--bgColor-muted, #f6f8fa); }
    .card h3 { font-size: 14px; line-height: 20px; overflow-wrap: anywhere; }
    .card h3 a:hover { color: var(--fgColor-accent, #0969da); }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
    .branches { overflow-wrap: anywhere; }
    .branches code {
      padding: 2px 5px; border-radius: 6px;
      color: var(--fgColor-accent, #0969da); background: var(--bgColor-accent-muted, #ddf4ff);
    }
    .state {
      display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px 1px 6px;
      border-radius: 99px; font-weight: 500; color: #fff;
    }
    .state svg { width: 12px; height: 12px; }
    .state.open { background: var(--bgColor-open-emphasis, #1f883d); }
    .state.draft { background: var(--bgColor-draft-emphasis, #59636e); }
    .state.merged { background: var(--bgColor-done-emphasis, #8250df); }
    .state.closed { background: var(--bgColor-closed-emphasis, #cf222e); }
    .added { color: var(--fgColor-success, #1a7f37); font-weight: 600; }
    .deleted { color: var(--fgColor-danger, #d1242f); font-weight: 600; }
    .body {
      position: relative; max-height: 220px; overflow: hidden; overflow-wrap: anywhere;
      mask-image: linear-gradient(#000 180px, transparent 220px);
    }
    .body > * { margin: 0 0 8px; }
    .body h4 { font-size: 12px; }
    .body ul, .body ol { padding-left: 20px; }
    .body pre { white-space: pre-wrap; }
    .body code { background: var(--bgColor-neutral-muted, #818b981f); padding: 1px 4px; border-radius: 4px; }
    .body pre code { background: none; padding: 0; }

    #list:popover-open { display: flex; flex-direction: column; overflow: hidden; }
    .items { position: relative; padding: 8px; overflow: auto; }
    .items a {
      display: grid; grid-template-columns: 16px 1fr 16px; gap: 2px 8px;
      padding: 6px 8px; border-radius: 6px;
    }
    .items a:hover { background: var(--bgColor-neutral-muted, #818b981f); }
    .items a[aria-current] { background: var(--bgColor-accent-muted, #ddf4ff); }
    .items .title { font-weight: 500; overflow-wrap: anywhere; }
    .items .meta { grid-column: 2; }
    .icon.open { color: var(--fgColor-open, #1a7f37); }
    .icon.draft { color: var(--fgColor-muted, #59636e); }
    .icon.merged { color: var(--fgColor-done, #8250df); }
    .icon.closed { color: var(--fgColor-closed, #d1242f); }
    .link { color: var(--fgColor-accent, #0969da); }
    .link:hover { text-decoration: underline; }

    #settings:popover-open { display: grid; }
    fieldset { border: 0; margin: 0; padding: 12px 16px; display: grid; gap: 8px; }
    fieldset + fieldset { border-top: 1px solid var(--borderColor-default, #d1d9e0); }
    legend { float: left; padding: 0; font-weight: 600; }
    label { display: grid; grid-template-columns: 16px 1fr; gap: 0 8px; cursor: pointer; }
    label input { margin: 2px 0 0; accent-color: var(--fgColor-accent, #0969da); }
    label .muted { grid-column: 2; }
    .clear { all: unset; cursor: pointer; justify-self: start; color: var(--fgColor-accent, #0969da); }
    @media (max-width: 600px) {
      #preview:popover-open { grid-template-columns: 1fr; }
      .card + .card { border-left: 0; border-top: 1px solid var(--borderColor-default, #d1d9e0); }
    }
    @media print { :host { display: none; } }`;

  // Builds an element. Strings become text nodes, so titles are never parsed as HTML.
  function h(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === false) continue;
      el.setAttribute(key, value === true ? "" : value);
    }
    el.append(...children.flat().filter((c) => c !== undefined && c !== null && c !== false));
    return el;
  }

  function icon(name, props) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", ICONS[name]);
    svg.append(path);
    return props ? h("span", props, svg) : svg;
  }

  // Copies only plain text formatting out of a PR description.
  const FORMATTING = new Set(
    "P UL OL LI STRONG EM B I CODE PRE BLOCKQUOTE BR DEL".split(" "),
  );
  const DROPPED = new Set("SCRIPT STYLE TEMPLATE SVG IMG VIDEO BUTTON INPUT".split(" "));
  function copyFormatting(from, to) {
    for (const node of from.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) to.append(node.textContent);
      if (node.nodeType !== Node.ELEMENT_NODE || DROPPED.has(node.tagName.toUpperCase())) continue;
      const tag = /^H[1-6]$/.test(node.tagName) ? "h4" : node.tagName;
      if (tag !== "h4" && !FORMATTING.has(tag)) {
        copyFormatting(node, to);
        continue;
      }
      const el = document.createElement(tag);
      copyFormatting(node, el);
      to.append(el);
    }
    return to;
  }

  const SETTINGS_HTML = `
    <header><h2>PR Paginator settings</h2></header>
    <fieldset>
      <legend>Position</legend>
      <label><input type="radio" name="position" value="bottom-left">Bottom left</label>
      <label><input type="radio" name="position" value="bottom-center">Bottom center</label>
      <label><input type="radio" name="position" value="bottom-right">Bottom right</label>
      <label><input type="radio" name="position" value="top">In GitHub's tab bar
        <span class="muted">Next to Code, Issues and Pull requests. Moves to the bottom if there isn't room.</span></label>
    </fieldset>
    <fieldset>
      <label><input type="checkbox" name="previews">Show previews on hover</label>
      <label><input type="checkbox" name="skipDrafts">Skip drafts</label>
      <label><input type="checkbox" name="includeClosed">Include closed pull requests
        <span class="muted">Applies when you open a PR from a link. Lists keep their own filters.</span></label>
    </fieldset>
    <fieldset><button class="clear link" type="button">Clear visited marks</button></fieldset>`;

  // callbacks: getSettings, onSetting(name, value), isVisited(path), onClearVisited, onRetry
  function create(callbacks) {
    const host = h("div", { id: "pr-paginator" });
    const root = host.attachShadow({ mode: "open" });
    const prev = h("a", { id: "prev" }, icon("left"), "Prev");
    const middle = h("button", { id: "middle", type: "button", popovertarget: "list" });
    const next = h("a", { id: "next" }, "Next", icon("right"));
    const retry = h("button", { id: "retry", type: "button", hidden: true }, "Retry");
    const cog = h(
      "button",
      { id: "cog", type: "button", popovertarget: "settings", "aria-label": "PR Paginator settings" },
      icon("gear"),
    );
    const bar = h(
      "nav",
      { class: "bar", "aria-label": "Move between pull requests" },
      prev, middle, next, retry, cog,
    );
    const panels = {
      preview: h("div", { id: "preview", popover: "manual" }),
      list: h("div", { id: "list", popover: "auto" }),
      settings: h("div", { id: "settings", popover: "auto" }),
    };
    panels.settings.innerHTML = SETTINGS_HTML;
    root.append(h("style", {}, CSS), bar, ...Object.values(panels));

    let view = null; // { pr, snap, prev, next } once loaded

    // --- Placement -----------------------------------------------------------

    // Opens the panel away from the nearest screen edge, lined up with the bar.
    function placePanel(name) {
      const r = bar.getBoundingClientRect();
      const width = Math.min(WIDTH[name], innerWidth - 32);
      const wanted = name === "settings" ? r.right - width : (r.left + r.right - width) / 2;
      const above = r.top > innerHeight / 2;
      Object.assign(panels[name].style, {
        width: `${width}px`,
        left: `${Math.max(16, Math.min(wanted, innerWidth - width - 16))}px`,
        right: "auto",
        top: above ? "auto" : `${r.bottom + 8}px`,
        bottom: above ? `${innerHeight - r.top + 8}px` : "auto",
        maxHeight: `${Math.min(560, (above ? r.top : innerHeight - r.bottom) - 24)}px`,
      });
    }

    // The bar sits over the empty end of GitHub's tab bar instead of inside it,
    // because React owns that element and may rebuild it at any time.
    function placeOverTabs() {
      const tabs = repoTabs();
      if (!tabs) return false;
      const box = tabs.getBoundingClientRect();
      const edges = [...tabs.querySelectorAll("a, button")]
        .filter((el) => el.offsetWidth)
        .map((el) => el.getBoundingClientRect().right);
      if (box.right - Math.max(0, ...edges) < (bar.offsetWidth || 300) + 40) return false;
      host.style.setProperty("--top", `${box.top + scrollY + (box.height - 28) / 2}px`);
      host.style.setProperty("--right", `${document.documentElement.clientWidth - box.right + 16}px`);
      return true;
    }

    // Called often: GitHub may rebuild or resize the page at any time.
    function attach() {
      if (!host.isConnected) document.documentElement.append(host);
      let where = callbacks.getSettings().position;
      if (where === "top" && !placeOverTabs()) where = "bottom-center";
      if (host.getAttribute("position") === where) return;
      host.setAttribute("position", where);
      closePreview();
      for (const name of ["list", "settings"]) {
        if (panels[name].matches(":popover-open")) placePanel(name);
      }
    }

    function detach() {
      closePreview();
      host.remove();
    }

    // --- Preview -------------------------------------------------------------

    let timer = 0;
    let previewId = 0;

    function closePreview() {
      clearTimeout(timer);
      previewId++;
      if (panels.preview.matches(":popover-open")) panels.preview.hidePopover();
    }

    function badge(state) {
      return h("span", { class: `state ${state}` }, icon(state), STATES[state]);
    }

    function card(side, item, active, data, failed) {
      const label = side === "prev" ? "Previous" : "Next";
      const props = { class: `card${active ? " active" : ""}` };
      if (!item) {
        const edge = side === "prev" ? "start" : "end";
        return h("section", props, h("p", { class: "muted" }, `${label}: you're at the ${edge} of the list.`));
      }
      const { repo, number, tab } = { ...parsePr(item.path), tab: view.pr.tab };
      const state = STATES[data?.state] ? data.state : (item.state ?? "open");
      const body = h("div", { class: "body" });
      if (data?.bodyHtml) copyFormatting(parseHtml(data.bodyHtml).body, body);
      else if (data) body.append(data.excerpt ?? "No description provided.");
      else body.append(failed ? "Couldn't load the preview." : "Loading preview…");
      return h(
        "section", props,
        h("p", { class: "muted" }, `${label} · ${repo}#${number}`),
        h("h3", {}, h("a", { href: item.path + tab }, item.title)),
        h(
          "div", { class: "row" },
          badge(state),
          item.author && h("span", { class: "muted" }, `by ${item.author}`),
          data?.added !== undefined && h("span", { class: "added" }, `+${data.added.toLocaleString()}`),
          data?.deleted !== undefined && h("span", { class: "deleted" }, `−${data.deleted.toLocaleString()}`),
          callbacks.isVisited(item.path) && h("span", { class: "muted row" }, icon("check"), "Visited"),
        ),
        data?.base && data.head &&
          h("div", { class: "branches" }, h("code", {}, data.base), " ← ", h("code", {}, data.head)),
        data?.review && h("p", { class: "muted" }, data.review),
        body,
      );
    }

    function openPreview(side) {
      if (!view || !callbacks.getSettings().previews) return;
      if (panels.list.matches(":popover-open") || panels.settings.matches(":popover-open")) return;
      const id = ++previewId;
      const { prev, next } = view;
      const sides = [["prev", prev], ["next", next]].map(([name, item]) => ({ name, item }));
      const draw = () => {
        if (id !== previewId) return;
        panels.preview.replaceChildren(
          ...sides.map((s) => card(s.name, s.item, s.name === side, s.data, s.failed)),
        );
      };
      for (const s of sides) {
        if (!s.item) continue;
        fetchPreview(s.item.path).then(
          (data) => ((s.data = data), draw()),
          () => ((s.failed = true), draw()),
        );
      }
      draw();
      placePanel("preview");
      if (!panels.preview.matches(":popover-open")) panels.preview.showPopover();
    }

    function schedule(fn, delay) {
      clearTimeout(timer);
      timer = setTimeout(fn, delay);
    }
    for (const [side, link] of [["prev", prev], ["next", next]]) {
      link.addEventListener("pointerenter", (e) => {
        if (e.pointerType === "touch") return;
        // Switching sides while the preview is open should feel immediate.
        schedule(() => openPreview(side), panels.preview.matches(":popover-open") ? 0 : 300);
      });
      link.addEventListener("pointerleave", () => schedule(closePreview, 250));
      link.addEventListener("focus", () => link.matches(":focus-visible") && openPreview(side));
      link.addEventListener("blur", () => schedule(closePreview, 250));
    }
    panels.preview.addEventListener("pointerenter", () => clearTimeout(timer));
    panels.preview.addEventListener("pointerleave", () => schedule(closePreview, 250));
    window.addEventListener("keydown", (e) => e.key === "Escape" && closePreview());

    // --- List ----------------------------------------------------------------

    function explain({ pr, snap }) {
      if (!snap.byNumber) {
        return ["Your list", "Prev and Next follow the list you opened this pull request from, with the same filters and order."];
      }
      const kind = snap.closed ? "All pull requests" : "Open pull requests";
      return [
        `${kind} in ${pr.repo}`,
        "You didn't open this pull request from a list, so Prev and Next follow the repository's, newest first. To follow your own list, open a pull request from any filtered GitHub list.",
      ];
    }

    function drawList() {
      if (!view) return panels.list.replaceChildren(h("header", {}, "Loading…"));
      const { pr, snap } = view;
      const [title, text] = explain(view);
      const query = new URL(snap.listUrl, location.origin).searchParams.get("q");
      const rows = snap.items.map((item) => {
        const { repo, number } = parsePr(item.path);
        const state = item.state ?? "open";
        const current = item.path.toLowerCase() === pr.path.toLowerCase();
        const visited = !current && callbacks.isVisited(item.path);
        return h(
          "a", { href: item.path + pr.tab, "aria-current": current && "page" },
          icon(state, { class: `icon ${state}`, title: STATES[state] }),
          h("span", { class: "title" }, item.title),
          visited ? icon("check", { class: "muted", title: "Visited" }) : h("span"),
          h("span", { class: "meta muted" }, `${repo}#${number}${item.author ? ` by ${item.author}` : ""}`),
        );
      });
      panels.list.replaceChildren(
        h(
          "header", {},
          h("h2", {}, title),
          h("p", { class: "muted" }, text),
          query && h("p", {}, h("code", {}, query)),
          h("a", { class: "link", href: snap.listUrl }, "Open this list on GitHub"),
        ),
        h("div", { class: "items" }, rows),
      );
    }

    panels.list.addEventListener("beforetoggle", (e) => {
      if (e.newState !== "open") return;
      closePreview();
      drawList();
      placePanel("list");
    });
    panels.list.addEventListener("toggle", (e) => {
      if (e.newState !== "open") return;
      const items = panels.list.querySelector(".items");
      const current = panels.list.querySelector("[aria-current]");
      if (current) items.scrollTop = current.offsetTop - items.clientHeight / 2;
    });

    // --- Settings ------------------------------------------------------------

    function fillSettings() {
      const settings = callbacks.getSettings();
      for (const input of panels.settings.querySelectorAll("input")) {
        const value = settings[input.name];
        input.checked = input.type === "radio" ? value === input.value : value;
      }
    }
    panels.settings.addEventListener("beforetoggle", (e) => {
      if (e.newState !== "open") return;
      closePreview();
      fillSettings();
      placePanel("settings");
    });
    panels.settings.addEventListener("change", ({ target }) => {
      callbacks.onSetting(target.name, target.type === "radio" ? target.value : target.checked);
    });
    const clear = panels.settings.querySelector(".clear");
    clear.addEventListener("click", () => {
      callbacks.onClearVisited();
      clear.textContent = "Visited marks cleared";
      setTimeout(() => (clear.textContent = "Clear visited marks"), 2000);
    });
    retry.addEventListener("click", callbacks.onRetry);

    // --- Bar -----------------------------------------------------------------

    function setLink(el, item, tab, key, emptyText) {
      if (!item) {
        el.removeAttribute("href");
        el.title = emptyText;
        return;
      }
      const { repo, number } = parsePr(item.path);
      const text = `${item.title}\n${repo}#${number}  (press ${key})`;
      el.setAttribute("href", item.path + tab);
      // With previews on, a tooltip would only cover the same information.
      if (callbacks.getSettings().previews) el.removeAttribute("title");
      else el.title = text;
    }

    function showLoading() {
      view = null;
      closePreview();
      if (panels.list.matches(":popover-open")) panels.list.hidePopover();
      setLink(prev, null, "", "", "");
      setLink(next, null, "", "", "");
      middle.replaceChildren("Loading…");
      middle.title = "";
      retry.hidden = true;
    }

    function showResult(result) {
      view = result;
      const { pr, snap } = result;
      const tab = pr.tab;
      setLink(prev, result.prev, tab, "[", "Start of the list");
      setLink(next, result.next, tab, "]", "End of the list");
      const name = !snap.byNumber ? "Your list" : snap.closed ? "All PRs" : "Open PRs";
      const pos = position(snap, pr);
      middle.replaceChildren(
        name,
        pos ? h("span", { class: "muted" }, `${pos.at} of ${pos.of}`) : "",
        icon("down"),
      );
      middle.title = "See the list Prev and Next follow";
    }

    function showError(error) {
      middle.replaceChildren("Couldn't load the list");
      middle.title = error.message;
      retry.hidden = false;
    }

    return { host, prev, next, attach, detach, showLoading, showResult, showError };
  }

  return { create };
})();
