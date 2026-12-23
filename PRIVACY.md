# Privacy

PR Paginator for GitHub sends nothing to its developer or to anyone else. It has no analytics, no error reporting and no server of its own.

Updated December 2026

## What it reads

It runs only on github.com. It reads the page address, and the pull request lists you open a pull request from: titles, authors, status and links. When you hover over Prev or Next, it also reads that pull request's branches, review state, size and description.

## What it stores

These stay in your browser, in the extension's own storage, which websites can't read:

- your settings
- the last list you opened a pull request from
- the addresses of up to 2,000 pull requests you have opened, so the list can mark them as seen

Each tab also keeps a copy of the list you are moving through in its storage for github.com, until you close the tab.

Descriptions are kept only until you close or reload the page.

## What it requests

It asks GitHub for more pages of your list, for the repository's own list if you opened a pull request from a link, and for previews. These requests go straight from your browser to github.com, using the login you already have there. Nothing goes anywhere else.

## Deleting it

"Clear seen marks" in the settings removes those addresses. Uninstalling the extension removes everything in its storage.

## Questions

[Open an issue](https://github.com/ttebify/github-pr-paginator/issues).
