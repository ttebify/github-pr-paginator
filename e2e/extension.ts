// Runs the built extension in Chromium against the stand-in for GitHub.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type BrowserContext, test as base, chromium } from "@playwright/test";
import { respond } from "./fake-github.ts";

export { expect } from "@playwright/test";

const BUILD = fileURLToPath(new URL("../.output/chrome-mv3", import.meta.url));

async function launch(): Promise<BrowserContext> {
  if (!existsSync(`${BUILD}/manifest.json`)) {
    throw new Error("Build the extension first: npm run build");
  }
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    // Set this to use a Chromium that Playwright didn't download itself.
    executablePath: process.env.CHROMIUM_PATH,
    args: [`--disable-extensions-except=${BUILD}`, `--load-extension=${BUILD}`],
  });
  context.setDefaultTimeout(10_000);
  await context.route("https://github.com/**", (route) =>
    route.fulfill(respond(route.request().url())),
  );
  return context;
}

// Chromium derives an unpacked extension's ID from its path.
const ID = createHash("sha256")
  .update(BUILD)
  .digest("hex")
  .slice(0, 32)
  .replace(/./g, (digit) => String.fromCharCode(97 + Number.parseInt(digit, 16)));

interface Fixtures {
  /** Writes settings straight to storage, as an older or newer version might have. */
  saveSettings(settings: Record<string, unknown>): Promise<void>;
}

// Starting a browser is slow, so tests share one and clear the extension's
// storage in between.
export const test = base.extend<Fixtures, { browserContext: BrowserContext }>({
  browserContext: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured argument.
    async ({}, use) => {
      const context = await launch();
      await use(context);
      await context.close();
    },
    { scope: "worker" },
  ],
  context: async ({ browserContext }, use) => {
    const page = await browserContext.newPage();
    await page.goto(`chrome-extension://${ID}/manifest.json`);
    await page.evaluate("chrome.storage.local.clear()");
    // Close the last test's pages only now: the browser quits when none are left.
    for (const other of browserContext.pages()) if (other !== page) await other.close();
    await use(browserContext);
  },
  saveSettings: async ({ context }, use) => {
    await use(async (settings) => {
      const page = await context.newPage();
      await page.goto(`chrome-extension://${ID}/manifest.json`);
      await page.evaluate(`chrome.storage.local.set({ settings: ${JSON.stringify(settings)} })`);
      await page.close();
    });
  },
});
