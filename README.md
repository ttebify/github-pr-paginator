# PR Paginator for GitHub

Review GitHub pull requests one after another, and see which ones you've already seen.

<p>
  <img src="docs/next.png" width="49%" alt="Press ] for the next pull request. A bar at the bottom of the page has Prev, Next and your place in the list.">
  <img src="docs/preview.png" width="49%" alt="See what's next before you open it. Hovering over Next shows the pull requests on either side, with their size, review state and description.">
  <img src="docs/list.png" width="49%" alt="Follow the list you came from. Clicking the middle of the bar shows the whole list, with the same filters and order.">
  <img src="docs/settings.png" width="49%" alt="Put the bar where you want it. Settings for position, hover previews, drafts and closed pull requests.">
</p>

Press `[` to go back. If you open a pull request from a link instead of a list, the bar follows the repo's open pull requests, newest first.

It uses the GitHub login you already have, and sends nothing to anyone but GitHub. See [PRIVACY.md](PRIVACY.md).

## Install

It isn't in the browser stores yet, so for now you build it yourself with [Node.js](https://nodejs.org) 24 or later.

```sh
git clone https://github.com/ttebify/github-pr-paginator.git
cd github-pr-paginator
npm install
```

- **Chrome, Edge and other Chromium browsers:** run `npm run build`. In `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose `.output/chrome-mv3`.
- **Firefox 140 or later:** run `npm run build:firefox`. In `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and choose `.output/firefox-mv3/manifest.json`. Firefox removes it when you quit.

Then reload any GitHub tabs that are already open.

## Limits

- On `github.com/pulls`, Prev and Next cover only the page of results you clicked from.
- It relies on GitHub's HTML, which can change without notice. If something breaks, please [open an issue](https://github.com/ttebify/github-pr-paginator/issues).
- It doesn't support GitHub Enterprise Server.

---

[Contributing](CONTRIBUTING.md) · [MIT license](LICENSE) · Icons from [Octicons](https://github.com/primer/octicons), also MIT

This is an independent project. It is not made or endorsed by GitHub.
