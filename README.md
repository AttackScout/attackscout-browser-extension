# AttackScout browser extension

[![Domain grade by AttackScout](https://attackscout.com/api/v1/grade/attackscout.com.svg)](https://attackscout.com/d/attackscout.com?src=badge&utm_source=github-readme&utm_medium=readme&utm_campaign=attackscout-browser-extension)

**See also:** [Pathly](https://pathlyhq.com/?utm_source=github-readme&utm_medium=readme&utm_campaign=attackscout-browser-extension), checkout and user-journey monitoring for online shops.

Firefox and Edge (Manifest V3). One click on the icon runs the public audit of the current site's domain and shows its grade, the main points to fix and upcoming deadlines.

Part of [AttackScout](https://attackscout.com/en?utm_source=github&utm_medium=repo&utm_campaign=attackscout-browser-extension): what an attacker can see of your site from the Internet, explained simply, with the fix.

## How it works

- Opening the popup makes **no** network call. The domain name of the active tab is sent to AttackScout only when you click **Run the public audit**.
- Permissions: `activeTab` and `storage`; host permission `https://attackscout.com/*`. No background script, no script injected in pages, no tracking.
- The API key is stored locally (`storage.local`, never synced).

## Get a free API key

Create a key (free account, no card): [https://attackscout.com/espace/cles?utm_source=extension&utm_medium=browser&utm_campaign=extension-cle](https://attackscout.com/espace/cles?utm_source=extension&utm_medium=browser&utm_campaign=extension-cle). Channel `browser_extension`, scope `scans:write`. Paste it in the extension's settings page.

## Build and test

```sh
npm ci
npm run coverage
npm run build   # dist/attackscout-firefox-<version>.zip and dist/attackscout-edge-<version>.zip
```

Load `dist/firefox` as a temporary add-on in Firefox (about:debugging), or `dist/edge` as an unpacked extension in Edge (edge://extensions).

## Limits

Free account quotas, per API key: 600 requests per hour and 100 audit requests per day (300 per day across all the keys of an account). A result less than 24 hours old is served from cache and still counts. Over quota the API answers HTTP 429 with a `Retry-After` header.

## License

MIT
