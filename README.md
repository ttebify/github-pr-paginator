# PR Paginator for GitHub

Adds **‹ Prev | Your list · 4 of 25 | Next › | ⚙** to every GitHub pull request page, so you can review one PR after another without going back to the list.

- **Prev / Next**, or `[` and `]`, move between PRs and keep the tab you are on, such as Files changed.
- **Hover over Prev or Next** to compare the PRs on either side: status, author, size, branches, review state and description.
- **Click the middle** to see the whole list, jump to any PR, and see which ones you have visited.

## Which list does it follow?

| Label | Meaning |
| --- | --- |
| **Your list** | You opened the PR from a GitHub list. Prev and Next follow that list, with its filters and order. |
| **Open PRs** | You opened the PR some other way, such as an email link. They follow the repo's open PRs, newest first. |
| **All PRs** | The same, with "Include closed pull requests" turned on. |

A plus sign, as in "4 of 25+", means the list has more pages that haven't been loaded yet.

## Settings

Click the cog to choose:

- **Position:** bottom left, center or right, or in GitHub's tab bar
- **Show previews on hover**
- **Skip drafts**
- **Include closed pull requests**, for PRs you open from a link

## Install

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `extension` folder.
3. Reload any GitHub tabs that are already open.

After changing the code, click the reload icon on the extension's card, then reload your GitHub tabs.

## How it works

There is no API token and no extension permission beyond running on `github.com`. Clicking a PR saves the list you clicked from in the browser's storage for github.com, along with your settings and visited marks. Further list pages and previews are fetched from GitHub using your existing login. Nothing is sent anywhere else.

| File | Purpose |
| --- | --- |
| `core.js` | List logic, with no page access |
| `github.js` | Everything that depends on GitHub's markup and internal URLs |
| `ui.js` | The bar and its panels |
| `content.js` | Storage, settings, keyboard and page changes |
| `icons.js` | Icons from [Octicons](https://github.com/primer/octicons) (MIT) |

## Limits

- On the global dashboard (`github.com/pulls`), Prev/Next cover only the page of results you clicked from, because GitHub renders that page in the browser.
- It relies on GitHub's HTML and undocumented URLs, which can change. If something stops working, start with `github.js`.

## Test

`npm test`
