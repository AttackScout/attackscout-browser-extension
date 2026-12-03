# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
Every release has its own section: the CI refuses a version tag without one
(`scripts/check-changelog.sh`).

## [Unreleased]

## [1.0.0] - 2026-12-06

### Added

- First stable release of the AttackScout browser extension for Firefox and Edge (Manifest V3): one click on the icon runs the public audit of the current site's domain and shows its grade (A to F), the main points to fix and the upcoming deadlines.
- Options page to store the free API key locally (`storage.local`, never synced), with a link to create it.
- Privacy by design: opening the popup makes no network call, the domain name is sent to AttackScout only when you click "Run the audit", no background script, no script injected in pages, no tracking. Permissions: `activeTab`, `storage` and host access to `https://attackscout.com/*`.
- Build script producing `attackscout-firefox-<version>.zip` and `attackscout-edge-<version>.zip`.

[Unreleased]: https://github.com/AttackScout/attackscout-browser-extension/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/AttackScout/attackscout-browser-extension/releases/tag/v1.0.0
