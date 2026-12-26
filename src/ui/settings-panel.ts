// The panel behind the cog. Every change applies at once, so the bar is the preview.
import type { SettingName, Settings } from "../storage";
import { h, icon } from "./dom";
import { type Appearance, applyLook, createHost } from "./look";
import type { Actions } from "./view";

type Toggle = { [K in SettingName]: Settings[K] extends boolean ? K : never }[SettingName];
type Pickable = Exclude<SettingName, Toggle>;

interface Choice<K extends Pickable> {
  value: Settings[K];
  label: string;
}

const LOOKS: (Choice<"look"> & { corners: Settings["corners"] })[] = [
  { value: "github", label: "GitHub", corners: "soft" },
  { value: "paper", label: "Paper", corners: "square" },
  { value: "ink", label: "Ink", corners: "soft" },
  { value: "marker", label: "Marker", corners: "square" },
  { value: "keys", label: "Keys", corners: "soft" },
  { value: "folio", label: "Folio", corners: "soft" },
];

const MARKERS: Choice<"marker">[] = [
  { value: "yellow", label: "Yellow" },
  { value: "orange", label: "Orange" },
  { value: "pink", label: "Pink" },
  { value: "green", label: "Green" },
  { value: "blue", label: "Blue" },
];

const SIZES: (Choice<"size"> & { short: string })[] = [
  { value: "small", label: "Small", short: "S" },
  { value: "regular", label: "Regular", short: "M" },
  { value: "large", label: "Large", short: "L" },
];

const CORNERS: Choice<"corners">[] = [
  { value: "square", label: "Square" },
  { value: "soft", label: "Soft" },
  { value: "round", label: "Round" },
];

const POSITIONS: Choice<"position">[] = [
  { value: "bottom-left", label: "Left" },
  { value: "bottom-center", label: "Center" },
  { value: "bottom-right", label: "Right" },
  { value: "top", label: "Tab bar" },
];

const TOGGLES: { value: Toggle; label: string; note?: string }[] = [
  { value: "previews", label: "Show previews on hover" },
  { value: "skipDrafts", label: "Skip drafts" },
  {
    value: "includeClosed",
    label: "Include closed pull requests",
    note: "Applies when you open a pull request from a link. Lists keep their own filters.",
  },
];

/** A bar small enough for the look picker, drawn with the real styles. */
function miniBar(look: Settings["look"]): HTMLElement {
  const end = (side: "left" | "right", key: string) =>
    look !== "folio" && h("i", { class: "end" }, icon(side), h("span", { class: "key" }, key));
  const middle = h("i", { class: "middle" }, h("mark", {}, "5"));
  const bar = h("span", { class: "bar" }, end("left", "["), middle, end("right", "]"));
  return createHost({ mini: "" }, bar);
}

const caption = (text: string) => h("span", { class: "caption" }, text);

function createTabs(sheets: Record<string, HTMLElement>): HTMLElement {
  const tabs = Object.entries(sheets).map(([label, sheet]) => {
    sheet.setAttribute("role", "tabpanel");
    sheet.setAttribute("aria-label", label);
    const tab = h("button", { class: "tab", type: "button", role: "tab" }, label);
    tab.addEventListener("click", () => show(tab));
    return { tab, sheet };
  });
  function show(chosen: HTMLElement | undefined) {
    for (const { tab, sheet } of tabs) {
      sheet.hidden = tab !== chosen;
      tab.setAttribute("aria-selected", String(tab === chosen));
      tab.tabIndex = tab === chosen ? 0 : -1;
    }
  }
  const list = h("div", { class: "tabs", role: "tablist" }, ...tabs.map(({ tab }) => tab));
  list.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    // There are only two, so both arrows lead to the other one.
    const other = tabs.find(({ tab }) => tab !== event.target)?.tab;
    show(other);
    other?.focus();
  });
  show(tabs[0]?.tab);
  return list;
}

export function createSettingsPanel(actions: Actions, onOpen: () => void): HTMLElement {
  // Each one makes part of the panel match the current settings.
  const refresh: ((settings: Settings) => void)[] = [];

  function update() {
    for (const run of refresh) run(actions.getSettings());
  }

  function change(changes: Partial<Settings>) {
    actions.onSettings(changes);
    update();
  }

  /** A row of radio buttons, each covered by a drawing of what it does. */
  function picker<K extends Pickable, C extends Choice<K>>(
    name: K,
    legend: string,
    className: string,
    choices: C[],
    draw: (choice: C) => Node[],
    changes = ({ value }: C) => ({ [name]: value }) as Partial<Settings>,
  ): HTMLElement {
    const labels = choices.map((choice) => {
      const { value, label } = choice;
      const input = h("input", { type: "radio", name, value, "aria-label": label });
      input.addEventListener("change", () => change(changes(choice)));
      refresh.push((settings) => {
        input.checked = settings[name] === value;
      });
      return h("label", { class: "choice", title: label }, input, ...draw(choice));
    });
    return h("fieldset", {}, h("legend", {}, legend), h("div", { class: className }, ...labels));
  }

  const looks = picker(
    "look",
    "Look",
    "looks",
    LOOKS,
    ({ value, label, corners }) => {
      const mini = miniBar(value);
      refresh.push(({ marker }) => {
        const look: Appearance = { look: value, marker, size: "regular", corners };
        applyLook(mini, look);
      });
      return [h("span", { class: "thumb" }, mini), caption(label)];
    },
    ({ value, corners }) => ({ look: value, corners }),
  );
  const markers = picker("marker", "Highlighter", "markers", MARKERS, ({ value }) => [
    h("span", { class: `stroke ${value}` }, icon("tick")),
  ]);
  const sizes = picker("size", "Size", "segments", SIZES, ({ short }) => [
    h("span", { class: "cell" }, short),
  ]);
  const corners = picker("corners", "Corners", "segments", CORNERS, ({ value }) => [
    h("span", { class: "cell" }, h("span", { class: `corner ${value}` })),
  ]);
  const positions = picker("position", "Position", "places", POSITIONS, ({ value, label }) => [
    h("span", { class: `place-page ${value}` }, h("i")),
    caption(label),
  ]);
  const note = h(
    "p",
    { class: "note" },
    "Next to Code, Issues and Pull requests. Moves to the bottom if there isn't room.",
  );
  positions.append(note);
  refresh.push(({ position }) => {
    note.hidden = position !== "top";
  });

  const toggles = TOGGLES.map(({ value: name, label, note }) => {
    const input = h("input", { type: "checkbox", name });
    input.addEventListener("change", () => change({ [name]: input.checked }));
    refresh.push((settings) => {
      input.checked = settings[name];
    });
    return h(
      "label",
      { class: "check" },
      input,
      label,
      note && h("span", { class: "muted" }, note),
    );
  });

  const clearText = "Clear seen marks";
  const clear = h("button", { class: "link", type: "button" }, clearText);
  clear.addEventListener("click", () => {
    actions.onClearVisited();
    clear.textContent = "Seen marks cleared";
    setTimeout(() => {
      clear.textContent = clearText;
    }, 2000);
  });

  const appearance = h(
    "div",
    { class: "sheet" },
    looks,
    markers,
    h("div", { class: "pair" }, sizes, corners),
    positions,
  );
  const behavior = h("div", { class: "sheet" }, ...toggles, h("div", { class: "foot" }, clear));
  const panel = h(
    "div",
    { id: "settings", popover: "auto" },
    h(
      "header",
      {},
      h("h2", {}, "Page Right settings"),
      createTabs({ Appearance: appearance, Behavior: behavior }),
    ),
    appearance,
    behavior,
  );
  panel.addEventListener("beforetoggle", (event) => {
    if (event.newState !== "open") return;
    update();
    onOpen();
  });
  return panel;
}
