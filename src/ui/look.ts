// Puts a look on an element. The styles for each one are in styles.css.
import { browser } from "wxt/browser";
import { pageTheme, type Theme } from "../github";
import type { Settings } from "../storage";
import { h } from "./dom";
import css from "./styles.css?inline";

export type Appearance = Pick<Settings, "look" | "marker" | "size" | "corners">;

/** An element with its own copy of the styles, so each one can have its own look. */
export function createHost(props: Record<string, string>, ...children: Node[]): HTMLElement {
  const host = h("div", props);
  host.attachShadow({ mode: "open" }).append(h("style", {}, css), ...children);
  return host;
}

// These two look the same whatever theme GitHub is in, and use the brand typeface.
const OWN_THEME: Partial<Record<Settings["look"], Theme>> = { paper: "light", ink: "dark" };

export function applyLook(host: HTMLElement, { look, marker, size, corners }: Appearance): void {
  const theme = OWN_THEME[look] ?? pageTheme();
  for (const [name, value] of Object.entries({ look, marker, size, corners, theme })) {
    if (host.dataset[name] !== value) host.dataset[name] = value;
  }
  if (look in OWN_THEME) void loadBesley();
}

let requested = false;

// A @font-face rule inside a shadow root is ignored, so the page has to hold the
// font. Loading it as bytes keeps GitHub's content security policy out of it.
async function loadBesley(): Promise<void> {
  if (requested) return;
  requested = true;
  try {
    const file = await fetch(browser.runtime.getURL("/fonts/Besley-Variable.woff2"));
    const font = new FontFace("Besley", await file.arrayBuffer(), { weight: "400 900" });
    document.fonts.add(await font.load());
  } catch {
    // Page numbers fall back to Rockwell or Georgia.
  }
}
