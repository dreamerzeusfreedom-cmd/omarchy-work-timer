# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[semantic versioning](https://semver.org/).

## [1.1.0] — 2026-12-10

### Added

- The last seven days as one bar per day, scaled against the busiest day, with
  the week's total and the goal streak in the header.
- Click a day in the strip to read its work, break and session count under it.
- A thin progress line under the clock showing how much of the current Pomodoro
  block has run.
- A notification the first time the daily goal is reached, sent once per day and
  recorded in the state file so a restart stays quiet.
- Long breaks: `longBreakAfter` and `longBreakMinutes`, with `0` disabling them.
- `reset` over IPC, alongside the existing commands.
- Documentation: `docs/INSTALLATION.md`, `docs/CONFIGURATION.md`,
  `docs/USAGE.md`, `docs/DEVELOPMENT.md`, `CONTRIBUTING.md`, this changelog, a
  popup screenshot, GitHub issue and pull request templates, and a CI workflow
  that runs the test suites.

### Changed

- The week strip and the goal streak compute their totals in one pass over the
  history instead of one pass per day.
- The README was rewritten around screenshots, features, requirements, the two
  documentation sets and the roadmap.
- The manifest version is now `1.1.0`, and its `license` field says what the
  shipped `LICENSE` file actually is (GPL-3.0) instead of MIT.

### Fixed

- Time the machine spent suspended is no longer credited to the session. A tick
  or save more than a minute late folds the session at the last tick seen and
  re-anchors it; the one-second tick, the ten-second autosave and teardown all
  use the same rule. Previously the autosave could win the race after a resume
  and fold the whole sleep into the session.
- The README no longer shows a mode word on the bar (it draws the icon and the
  clock only), mentions the week's total, describes left click as a toggle, and
  lists the `tests/` and `LICENSE` files.
- `install.sh` no longer leaves files from a previous version in the deployed
  folder: the folder is replaced as a whole.

## [1.0.0] — initial version

- Bar widget with a work/break clock, mode icon and tooltip; the icon alone on a
  vertical bar.
- Today's work, break and session count, progress toward a daily goal, and the
  controls (Work, Break, Pause/Resume, Reset, Stop).
- Optional Pomodoro blocks with desktop notifications.
- State stored as a base plus a wall-clock anchor in
  `~/.local/state/omarchy/worktimer/state.json`, folded every ten seconds and on
  every transition, with 92 days of history and multi-monitor revision syncing.
- IPC commands for the card and the timer, for use in Hyprland bindings.
- Theme-derived colors, spacing and typography, English strings in `i18n/`, an
  install and uninstall script, and two node test suites.
