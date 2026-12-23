import type { Neighbors, PullRequest, Snapshot, State } from "../list";
import type { Settings } from "../storage";

/** What the bar shows once the list has loaded. */
export interface View extends Neighbors {
  pr: PullRequest;
  snap: Snapshot;
}

/** What the page script provides to the interface. */
export interface Actions {
  getSettings(): Settings;
  onSetting<K extends keyof Settings>(name: K, value: Settings[K]): void;
  isVisited(path: string): boolean;
  onClearVisited(): void;
  onRetry(): void;
}

export const STATE_NAMES: Record<State, string> = {
  open: "Open",
  draft: "Draft",
  merged: "Merged",
  closed: "Closed",
};
