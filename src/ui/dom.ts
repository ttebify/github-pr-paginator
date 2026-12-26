import { ICONS, type IconName } from "./icons";

type Child = Node | string | false | null | undefined;
type Props = Record<string, string | boolean | undefined>;

/** Builds an element. Strings become text nodes, so titles are never parsed as HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;
    el.setAttribute(key, value === true ? "" : value);
  }
  for (const child of children) if (child) el.append(child);
  return el;
}

export function icon(name: IconName, className?: string): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  if (className) svg.setAttribute("class", className);
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg;
}

export const isOpen = (panel: HTMLElement) => panel.matches(":popover-open");

const FORMATTING = new Set("P UL OL LI STRONG EM B I CODE PRE BLOCKQUOTE BR DEL".split(" "));
const DROPPED = new Set("SCRIPT STYLE TEMPLATE SVG IMG VIDEO BUTTON INPUT".split(" "));

/**
 * Copies only plain text formatting out of a PR description. Elements are made
 * afresh without their attributes, so nothing in a description can run or load.
 */
export function copyFormatting(from: Node, to: HTMLElement): void {
  for (const node of from.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) to.append(node.textContent ?? "");
    if (!(node instanceof Element)) continue;
    const name = node.tagName.toUpperCase();
    if (DROPPED.has(name)) continue;
    const tag = /^H[1-6]$/.test(name) ? "h4" : FORMATTING.has(name) && name;
    if (!tag) {
      copyFormatting(node, to);
      continue;
    }
    const el = document.createElement(tag);
    copyFormatting(node, el);
    to.append(el);
  }
}
