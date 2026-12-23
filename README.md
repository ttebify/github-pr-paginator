# PR Paginator for GitHub

Review GitHub pull requests one after another, and see which ones you've already seen.

AI writes a lot of code now, and someone still has to review it. PR Paginator adds a small bar to every pull request page, so you can work through your list without losing your place.

![The bar at the bottom of a pull request, with a preview of the pull requests on either side](docs/preview.png)

- **Move:** click Prev or Next, or press `[` and `]`. You stay on the same tab, such as Files changed.
- **Preview:** hover over Prev or Next to see a pull request's size, review state and description before you open it.
- **Keep track:** click the middle of the bar to see the whole list. The ones you've seen have a check mark.

It works in Chrome, Edge and other Chromium browsers, and in Firefox 140 or later. It uses the GitHub login you already have, and sends nothing to anyone but GitHub. See [PRIVACY.md](PRIVACY.md).

## Install

It isn't in the browser stores yet, so for now you load it yourself. You need [Node.js](https://nodejs.org) 24 or later.

```sh
git clone https://github.com/ttebify/github-pr-paginator.git
cd github-pr-paginator
npm install
```

**Chrome, Edge and other Chromium browsers**

1. Run `npm run build`.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `.output/chrome-mv3` folder.
4. Reload any GitHub tabs that are already open.

**Firefox**

1. Run `npm run build:firefox`.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on** and choose `.output/firefox-mv3/manifest.json`. Firefox removes it when you quit.

## Which list does it follow?

| Label         | Meaning                                                                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------- |
| **Your list** | You opened the PR from a GitHub list. Prev and Next follow that list, with its filters and order.       |
| **Open PRs**  | You opened the PR some other way, such as an email link. They follow the repo's open PRs, newest first. |
| **All PRs**   | The same, with "Include closed pull requests" turned on.                                                |

A plus sign, as in "4 of 25+", means the list has more pages that haven't been loaded yet.

## Settings

Click the cog to choose:

- **Position:** bottom left, center or right, or in GitHub's tab bar
- **Show previews on hover**
- **Skip drafts**
- **Include closed pull requests**, for PRs you open from a link

## Limits

- On the global dashboard (`github.com/pulls`), Prev and Next cover only the page of results you clicked from, because GitHub renders that page in the browser.
- It relies on GitHub's HTML and undocumented URLs, which can change without notice. If something stops working, please [open an issue](https://github.com/ttebify/github-pr-paginator/issues).
- It doesn't support GitHub Enterprise Server.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). The icons are [Octicons](https://github.com/primer/octicons), also MIT.

This is an independent project. It is not made or endorsed by GitHub.
