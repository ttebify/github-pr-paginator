import type { Page } from "@playwright/test";
import { expect, test } from "./extension.ts";
import { BIG_REPO, CURRENT, LIST, ORIGIN, REPO } from "./fake-github.ts";

const pull = (number: number, tab = "") => `${REPO}/pull/${number}${tab}`;
const middle = (page: Page) => page.locator("#middle");
const prev = (page: Page) => page.locator("#prev");
const next = (page: Page) => page.locator("#next");

async function openFromList(page: Page, number = CURRENT) {
  await page.goto(LIST);
  await page.click(`a[href$="/pull/${number}"]`);
  await expect(middle(page)).toContainText("Your list");
}

async function openByLink(page: Page, path: string) {
  await page.goto(ORIGIN + path);
  await expect(middle(page)).toContainText("PRs");
}

async function setOption(page: Page, label: string) {
  await page.locator("#cog").click();
  await page.getByLabel(label).click();
  await page.keyboard.press("Escape");
}

test.describe("moving between pull requests", () => {
  test("follows the list it was opened from", async ({ page }) => {
    await openFromList(page);
    await expect(middle(page)).toHaveText("Your list5 of 12");
    await next(page).click();
    await expect(page).toHaveURL(ORIGIN + pull(396));
    await expect(middle(page)).toHaveText("Your list6 of 12");
    await prev(page).click();
    await expect(page).toHaveURL(ORIGIN + pull(CURRENT));
  });

  test("stops at both ends", async ({ page }) => {
    await openFromList(page, 412);
    await expect(prev(page)).not.toHaveAttribute("href");
    await expect(next(page)).toHaveAttribute("href", pull(409));
    await openFromList(page, 371);
    await expect(prev(page)).toHaveAttribute("href", pull(377));
    await expect(next(page)).not.toHaveAttribute("href");
  });

  test("[ and ] move, except while typing", async ({ page }) => {
    await openFromList(page);
    await page.getByLabel("Comment").focus();
    await page.keyboard.press("]");
    await expect(page.getByLabel("Comment")).toHaveValue("]");
    expect(page.url()).toBe(ORIGIN + pull(CURRENT));

    await page.getByLabel("Comment").blur();
    await page.keyboard.press("]");
    await expect(page).toHaveURL(ORIGIN + pull(396));
    await expect(middle(page)).toContainText("6 of 12");
    await page.keyboard.press("[");
    await expect(page).toHaveURL(ORIGIN + pull(CURRENT));
  });

  test("stays on the same tab", async ({ page }) => {
    await openFromList(page);
    await page.goto(ORIGIN + pull(CURRENT, "/changes"));
    await expect(next(page)).toHaveAttribute("href", pull(396, "/changes"));
    await expect(prev(page)).toHaveAttribute("href", pull(401, "/changes"));
  });

  test("loads the next page of the list when it reaches the edge", async ({ page }) => {
    await page.goto(`${ORIGIN}${BIG_REPO}/pulls?q=is%3Aopen`);
    await page.click(`a[href$="/pull/36"]`);
    await expect(middle(page)).toHaveText("Your list25 of 60");
    await expect(next(page)).toHaveAttribute("href", `${BIG_REPO}/pull/35`);
    await next(page).click();
    await expect(middle(page)).toHaveText("Your list26 of 60");
    await expect(prev(page)).toHaveAttribute("href", `${BIG_REPO}/pull/36`);
  });

  test("keeps up when GitHub changes page without reloading", async ({ page }) => {
    await openFromList(page);
    await page.evaluate((path) => history.pushState({}, "", path), pull(391));
    await expect(middle(page)).toHaveText("Your list7 of 12");
    await page.evaluate((path) => history.pushState({}, "", path), `${REPO}/issues`);
    await expect(page.locator("#pr-paginator")).toHaveCount(0);
    await page.evaluate((path) => history.pushState({}, "", path), pull(396));
    await expect(middle(page)).toHaveText("Your list6 of 12");
  });
});

test.describe("choosing the list", () => {
  test("follows open pull requests when opened by a link", async ({ page }) => {
    await openByLink(page, pull(CURRENT));
    await expect(middle(page)).toHaveText("Open PRs5 of 12");
  });

  test("finds the place of a closed pull request", async ({ page }) => {
    await openByLink(page, pull(397));
    await expect(middle(page)).toHaveText("Open PRs");
    await expect(prev(page)).toHaveAttribute("href", pull(398));
    await expect(next(page)).toHaveAttribute("href", pull(396));
  });

  test("finds the right page of a long list", async ({ page }) => {
    await openByLink(page, `${BIG_REPO}/pull/5`);
    await expect(middle(page)).toHaveText("Open PRs56 of 60");
    await expect(prev(page)).toHaveAttribute("href", `${BIG_REPO}/pull/6`);
  });

  test("carries the list into a new tab", async ({ page, context }) => {
    await page.goto(LIST);
    const opened = context.waitForEvent("page");
    await page.click(`a[href$="/pull/${CURRENT}"]`, { modifiers: ["ControlOrMeta"] });
    await expect(middle(await opened)).toHaveText("Your list5 of 12");
  });

  test("offers a retry when the list can't be loaded", async ({ page }) => {
    await page.route("**/pulls?**", (route) => route.fulfill({ status: 500, body: "" }));
    await page.goto(ORIGIN + pull(CURRENT));
    await expect(middle(page)).toHaveText("Couldn't load the list");
    await expect(middle(page)).toHaveAttribute("title", "GitHub returned 500");
    await page.unroute("**/pulls?**");
    await page.locator("#retry").click();
    await expect(middle(page)).toHaveText("Open PRs5 of 12");
    await expect(page.locator("#retry")).toBeHidden();
  });
});

test.describe("previews", () => {
  test("compare both sides on hover", async ({ page }) => {
    await openFromList(page);
    await next(page).hover();
    const cards = page.locator("#preview .card");
    await expect(cards).toHaveCount(2);
    await expect(cards.nth(0)).toContainText("Previous · tidewater/harbor-app#401");
    await expect(cards.nth(0).locator("li")).toHaveCount(2);
    await expect(cards.nth(1)).toHaveClass("card active");
    for (const text of [
      "Open",
      "by lena-m",
      "+24",
      "−9",
      "main ← earlier-reminder",
      "1 approval",
    ]) {
      await expect(cards.nth(1)).toContainText(text);
    }
    await page.mouse.move(0, 0);
    await expect(page.locator("#preview")).toBeHidden();
  });

  test("never run or load anything from a description", async ({ page }) => {
    await openFromList(page, 412);
    await next(page).hover();
    const body = page.locator("#preview .card.active .body");
    await expect(body).toContainText("Banks time out.");
    expect(await body.innerHTML()).toBe("<h4>Why</h4><p>Banks time out.</p>");
    await expect(page).toHaveTitle("Demo");
  });

  test("say so when they can't be loaded", async ({ page }) => {
    await openFromList(page, 380);
    await next(page).hover();
    await expect(page.locator("#preview .card.active")).toContainText("Couldn't load the preview.");
  });
});

test.describe("list panel", () => {
  test("shows the list, with states, authors and seen marks", async ({ page }) => {
    await openFromList(page, 409);
    await openFromList(page);
    await middle(page).click();
    const items = page.locator("#list .items a");
    await expect(items).toHaveCount(12);
    await expect(page.locator("#list header")).toContainText("is:open review-requested:@me");
    await expect(page.locator("#list [aria-current]")).toContainText("#398 by priya-n");
    await expect(items.nth(2).getByTitle("Draft")).toBeVisible();
    await expect(page.getByTitle("Seen")).toHaveCount(1);
    await expect(items.nth(1).getByTitle("Seen")).toBeVisible();
    await items.nth(11).click();
    await expect(page).toHaveURL(ORIGIN + pull(371));
  });

  test("keeps every mark when several are opened at once", async ({ page, context }) => {
    const numbers = [412, 409, 405, 401, 396, 391];
    await Promise.all(
      numbers.map(async (number) => {
        const tab = await context.newPage();
        await tab.goto(ORIGIN + pull(number));
        await expect(middle(tab)).toContainText("Open PRs");
      }),
    );
    await openByLink(page, pull(CURRENT));
    await middle(page).click();
    await expect(page.getByTitle("Seen")).toHaveCount(numbers.length);
    await page.keyboard.press("Escape");

    await page.locator("#cog").click();
    await page.getByRole("button", { name: "Clear seen marks" }).click();
    await page.keyboard.press("Escape");
    await middle(page).click();
    await expect(page.locator("#list .items a")).toHaveCount(12);
    await expect(page.getByTitle("Seen")).toHaveCount(0);
  });
});

test.describe("settings", () => {
  test("move the bar, and are kept", async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 800 });
    await openFromList(page);
    const box = async () => {
      const found = await page.locator(".bar").boundingBox();
      if (!found) throw new Error("The bar isn't visible");
      return found;
    };
    const center = await box();
    expect(center.x + center.width / 2).toBeCloseTo(600, 0);
    await setOption(page, "Bottom left");
    expect((await box()).x).toBe(16);
    await setOption(page, "Bottom right");
    const right = await box();
    expect(right.x + right.width).toBe(1200 - 16);
    await setOption(page, "In GitHub's tab bar");
    expect((await box()).y).toBeLessThan(60);

    await page.reload();
    await expect(middle(page)).toContainText("5 of 12");
    expect((await box()).y).toBeLessThan(60);
    // Too narrow for the tab bar, so it falls back to the bottom.
    await page.setViewportSize({ width: 400, height: 800 });
    await expect(page.locator("#pr-paginator")).toHaveAttribute("position", "bottom-center");
  });

  test("turn previews off", async ({ page }) => {
    await openFromList(page);
    await expect(next(page)).not.toHaveAttribute("title");
    await setOption(page, "Show previews on hover");
    await expect(next(page)).toHaveAttribute("title", /arrival reminder.*\n.*#396 {2}\(press \]\)/);
    await next(page).hover();
    await page.waitForTimeout(600); // Twice the delay before a preview opens.
    await expect(page.locator("#preview")).toBeHidden();
  });

  test("skip drafts", async ({ page }) => {
    await openFromList(page, 401);
    await expect(prev(page)).toHaveAttribute("href", pull(405));
    await setOption(page, "Skip drafts");
    await expect(prev(page)).toHaveAttribute("href", pull(409));
  });

  test("include closed pull requests", async ({ page }) => {
    await openByLink(page, pull(CURRENT));
    await setOption(page, "Include closed pull requests");
    await expect(middle(page)).toHaveText("All PRs5 of 14");
    await expect(next(page)).toHaveAttribute("href", pull(397));
  });

  test("apply to other open tabs", async ({ page, context }) => {
    await openFromList(page);
    const other = await context.newPage();
    await openByLink(other, `${BIG_REPO}/pull/5`);
    await setOption(page, "Bottom left");
    await expect(other.locator("#pr-paginator")).toHaveAttribute("position", "bottom-left");
  });
});

test("leaves nothing in github.com's lasting storage", async ({ page }) => {
  await openFromList(page);
  await setOption(page, "Skip drafts");
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});
