# PR Paginator for GitHub

Adds **‹ Prev | list | Next ›** to every GitHub pull request page, so you can review one PR after another without going back to the list.

- Open a PR from any list and Prev/Next follow that list, with its filters and sort order.
- Open a PR from a direct link and they follow the repo's open PRs, newest first.
- `[` and `]` do the same from the keyboard.
- The tab you are on (such as Files changed) is kept when you move.

## Install

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `extension` folder.
3. Reload any GitHub tabs that are already open.

## How it works

There is no API token and no extension permission beyond running on `github.com`. Clicking a PR saves the list you clicked from in the browser's storage for github.com. When you reach the edge of it, the extension fetches the neighbouring list page from GitHub using your existing login. Nothing is sent anywhere else.

## Limits

- On the global dashboard (`github.com/pulls`), Prev/Next cover only the page of results you clicked from, because GitHub renders that page in the browser.
- It reads GitHub's HTML. If the buttons stop finding PRs, check the selector in `readItems` in `extension/content.js`.

## Test

`npm test`
