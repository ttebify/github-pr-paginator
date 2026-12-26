# Contributing

Bug reports and pull requests are welcome. For a new feature, please open an issue first. The extension is meant to stay small.

## Set up

You need Node.js 24 or later.

```sh
npm install
npx playwright install chromium   # for the browser tests
npm run dev                       # opens Chrome with the extension, and reloads it as you edit
```

`npm run dev:firefox` does the same in Firefox.

`npm install` also turns on a Git hook that refuses commit messages that credit AI tools. GitHub checks commits and pull requests for the same thing.

## Check your change

```sh
npm run fix                         # lint and formatting
npm run typecheck
npm test                            # list logic
npm run build && npm run test:e2e   # the built extension, against a stand-in for GitHub
```

The browser tests only run in Chromium, so please try interface changes in Firefox by hand.

## Good to know

- Everything that depends on GitHub's pages is in `src/github.ts`. If GitHub changes, fix it there and in `e2e/fake-github.ts`, so the tests match the real site.
- Never insert HTML from GitHub into the page. Descriptions are rebuilt from a short list of formatting tags.

## Security

Please don't open a public issue for a vulnerability. Use **Report a vulnerability** on the repository's Security tab.

## Releasing

1. Run `npm version <patch|minor|major>`, then push the commit and the tag. CI attaches the zips to a draft GitHub release.
2. Upload the zips to the browser stores. Mozilla also needs the `sources` zip.
