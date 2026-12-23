import type { Position, Settings } from "../storage";
import { h } from "./dom";
import type { Actions } from "./view";

type Toggle = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];

interface Choice<T> {
  value: T;
  label: string;
  note?: string;
}

const POSITIONS: Choice<Position>[] = [
  { value: "bottom-left", label: "Bottom left" },
  { value: "bottom-center", label: "Bottom center" },
  { value: "bottom-right", label: "Bottom right" },
  {
    value: "top",
    label: "In GitHub's tab bar",
    note: "Next to Code, Issues and Pull requests. Moves to the bottom if there isn't room.",
  },
];

const TOGGLES: Choice<Toggle>[] = [
  { value: "previews", label: "Show previews on hover" },
  { value: "skipDrafts", label: "Skip drafts" },
  {
    value: "includeClosed",
    label: "Include closed pull requests",
    note: "Applies when you open a PR from a link. Lists keep their own filters.",
  },
];

export function createSettingsPanel(actions: Actions, onOpen: () => void): HTMLElement {
  // Each one sets its input to match the saved settings.
  const refresh: ((settings: Settings) => void)[] = [];

  const field = <T>({ label, note }: Choice<T>, input: HTMLInputElement) =>
    h("label", {}, input, label, note && h("span", { class: "muted" }, note));

  const positions = POSITIONS.map((choice) => {
    const input = h("input", { type: "radio", name: "position", value: choice.value });
    input.addEventListener("change", () => actions.onSetting("position", choice.value));
    refresh.push(({ position }) => {
      input.checked = position === choice.value;
    });
    return field(choice, input);
  });

  const toggles = TOGGLES.map((choice) => {
    const input = h("input", { type: "checkbox", name: choice.value });
    input.addEventListener("change", () => actions.onSetting(choice.value, input.checked));
    refresh.push((settings) => {
      input.checked = settings[choice.value];
    });
    return field(choice, input);
  });

  const clearText = "Clear seen marks";
  const clear = h("button", { class: "clear link", type: "button" }, clearText);
  clear.addEventListener("click", () => {
    actions.onClearVisited();
    clear.textContent = "Seen marks cleared";
    setTimeout(() => {
      clear.textContent = clearText;
    }, 2000);
  });

  const panel = h(
    "div",
    { id: "settings", popover: "auto" },
    h("header", {}, h("h2", {}, "PR Paginator settings")),
    h("fieldset", {}, h("legend", {}, "Position"), ...positions),
    h("fieldset", {}, ...toggles),
    h("fieldset", {}, clear),
  );
  panel.addEventListener("beforetoggle", (event) => {
    if (event.newState !== "open") return;
    for (const update of refresh) update(actions.getSettings());
    onOpen();
  });
  return panel;
}
