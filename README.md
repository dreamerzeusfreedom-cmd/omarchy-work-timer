# Work & Break Timer for Omarchy

A work/break timer that lives in the Omarchy bar. It counts the session, keeps
today's work and break totals, tracks a daily goal and the last seven days, and
can run as a Pomodoro cycle with long breaks. One small QML widget, no daemon,
no autostart entry, no second bar.

```
󰔛 01:24:35
```

<img src="docs/assets/popup.png" alt="The timer's popup: clock, today's totals, goal progress, controls and the last seven days" width="276">

The icon is `󰔛` while working and `󰒲` on a break. The card shows the live
clock, today's work, break and session count, progress toward the daily goal,
the controls, and one bar per day for the last seven days with the week's total
and the streak of days that reached the goal.

## Features

- **Bar timer** with a mode icon; a vertical bar shows the icon alone. The
  tooltip carries the mode, the live clock and today's work.
- **Today at a glance**: work time, break time, sessions, and a goal bar with
  the percentage implied by its fill.
- **The week**: seven bars drawn against the busiest day, tinted with the accent
  on days that reached the goal, plus the week's total and the streak. Click a
  bar to read that day's work, break and session count under the strip.
- **Pomodoro, optional**: work/break targets, a long break after every Nth work
  block, and a thin line under the clock showing how much of the block is gone.
- **Notifications**: one when a block ends, and one the first time the daily
  goal is reached. Both can be turned off.
- **Accurate time**, because the session is stored as a base plus a wall-clock
  anchor rather than a counter: no drift, the same figure on every monitor, and
  a save never makes the clock jump.
- **Sleep and suspend** are not credited to the session: a tick or save that
  arrives more than a minute late is treated as a gap, not as worked time.
- **Restart-safe**: the state is folded to disk every ten seconds and on every
  transition, and a restored session never counts the time the shell was off.
- **Native integration**: colors, spacing, radii and fonts come from the live
  Omarchy theme; strings come from `i18n/`; the widget is driven by the shell's
  IPC, so any keybinding can start, pause or stop it.
- **Lightweight**: one state file, one-second repaint of a label, no polling of
  anything else, no extra process.

## Requirements

- Omarchy with its Quickshell shell (`omarchy-shell`, `omarchy` CLI).
- `jq`, used by `install.sh` and `uninstall.sh`.
- `node` for the test suites (not needed to run the widget).

## Install

```bash
git clone https://github.com/dreamerzeusfreedom-cmd/omarchy-work-timer omarchy-worktimer
cd omarchy-worktimer
./install.sh --dry-run   # what it would do, without doing it
./install.sh
```

`install.sh` copies the plugin to
`~/.config/omarchy/plugins/toutankhamoun.worktimer/`, validates the manifest,
puts the widget on the left of the bar if it is not placed already, and
restarts the shell so the new QML is actually loaded. Full details, including
the shell restart caveat, are in [docs/INSTALLATION.md](docs/INSTALLATION.md).

## Use

| Action | Bar timer | Popup |
| --- | --- | --- |
| Left click | opens the card; a second click closes it | — |
| Right click | switches Work ↔ Break, starting the other mode, and closes the card | saves the session that just ended |
| Middle click | pause / resume | — |
| Work / Break | — | starts that mode, saving the previous session |
| Pause / Resume | — | freezes or continues the current session |
| Reset | — | discards the current session, keeps totals |
| Stop | — | saves the session and parks the timer |

Clicking outside closes the card. Closing it never stops the clock: the running
session is kept by the shell and the bar label is the same timer.

Sessions, statistics, goals and the week strip are explained in
[docs/USAGE.md](docs/USAGE.md).

## Keyboard

The timer answers over the shell's IPC, without opening the card:

```bash
omarchy-shell toutankhamoun.worktimer toggle       # show or hide the card
omarchy-shell toutankhamoun.worktimer open
omarchy-shell toutankhamoun.worktimer close
omarchy-shell toutankhamoun.worktimer startWork    # saves the session that ended
omarchy-shell toutankhamoun.worktimer startBreak
omarchy-shell toutankhamoun.worktimer togglePause  # pause or resume
omarchy-shell toutankhamoun.worktimer reset        # discard the current session
omarchy-shell toutankhamoun.worktimer stop         # saves and parks the timer
```

Bind any of them in `~/.config/hypr/bindings.lua`, for example:

```lua
o.bind("SUPER + SHIFT + T", "Work timer", "omarchy-shell toutankhamoun.worktimer toggle")
o.bind("SUPER + SHIFT + W", "Start work", "omarchy-shell toutankhamoun.worktimer startWork")
```

Quickshell reads its IPC target list when the shell starts, so restart the shell
once after installing and again after changing the commands in the handler.

## Settings

The widget's options live in `shell.json` like every Omarchy bar widget:

```bash
omarchy bar set toutankhamoun.worktimer pomodoro true
omarchy bar set toutankhamoun.worktimer workMinutes 50
omarchy bar set toutankhamoun.worktimer breakMinutes 10
omarchy bar set toutankhamoun.worktimer longBreakAfter 4
omarchy bar set toutankhamoun.worktimer longBreakMinutes 15
omarchy bar set toutankhamoun.worktimer dailyGoalHours 6
omarchy bar set toutankhamoun.worktimer notify false
```

| Key | Default | Meaning |
| --- | --- | --- |
| `pomodoro` | `false` | When a block reaches its target: notify, save it and switch mode |
| `workMinutes` | `25` | Pomodoro work block length |
| `breakMinutes` | `5` | Pomodoro break block length |
| `longBreakAfter` | `4` | Every Nth work block is followed by a long break; `0` turns long breaks off |
| `longBreakMinutes` | `15` | Long break length |
| `dailyGoalHours` | `6` | Daily work goal; `0` hides the goal row, the streak and the accent in the week strip |
| `notify` | `true` | Desktop notifications when a block ends and when the goal is reached |

With Pomodoro off (the default) the timer simply counts up and switching is
manual. Ranges, validation and examples are in
[docs/CONFIGURATION.md](docs/CONFIGURATION.md).

## Data

One file, written atomically by Quickshell's `FileView`:

```
~/.local/state/omarchy/worktimer/state.json
```

`rev` counts writes, `savedAt` is when the snapshot was taken, and `elapsedBase`
plus `anchorMs` is the running session, so restoring re-anchors instead of
crediting shell downtime. History keeps 92 days (at most 1200 sessions) in local
time, midnight splits a session, and a session longer than seven days is capped.
Multiple monitors sync through the file: a newer revision is adopted, an older
one is ignored, and only the first bar surface writes and notifies. The schema
and the guarantees are in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md#state-file).

## Checks

```bash
node tests/model.test.js           # the state and time rules, no desktop needed
node tests/popup-contract.test.js  # popup, click and IPC wiring, read from the QML
omarchy plugin validate .          # the manifest and QML with the shell's own tools
omarchy agent look plugin .        # offscreen render, prints QML errors
```

## Project structure

```
BarWidget.qml     the widget: bar button, popup card, clock, IPC, file I/O
Model.js          pure state and time rules, Qt-free, run under node by the tests
i18n/en.json      strings
manifest.json     plugin id, kind, bar defaults and settings schema
install.sh        deploy, place on the bar, restart the shell
uninstall.sh      remove the widget, keep or --purge the history
tests/            model.test.js, popup-contract.test.js
docs/             installation, configuration, usage, development
```

Development notes, the architecture and the state format are in
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Roadmap

- A session list in the popup (start, end, type, duration per session). The
  history is already stored with those fields; only the view is missing.
- Optional session tags. The popup has no text field, so this needs a small
  entry surface first; until then tags would only be editable from the CLI.
- A compact "today" mode for the bar (icon and goal progress instead of the
  clock) for people who want less noise.
- Long breaks and the goal streak could share one line when the goal is off,
  so the strip's header stays short.

## Contributing

Bug reports, themes and translations are welcome. See
[CONTRIBUTING.md](CONTRIBUTING.md) and [CHANGELOG.md](CHANGELOG.md). The short
version: one branch per change, run both test suites plus
`omarchy plugin validate .`, and keep the widget free of extra processes and
dependencies.

## Why not Waybar

This Omarchy release has no Waybar: the bar, notification daemon and panels all
run inside one long-lived Quickshell process, `omarchy-shell`. Installing Waybar
would mean a second, foreign bar. The native way to add a bar item is a shell
plugin, so this is one: a `bar-widget` kind with a `PopupCard`, loaded by the
shell it belongs to, following the theme live. It also means there is no extra
process, no autostart entry and no background service to manage — the timer
starts, stops and reloads with `omarchy-shell`.

## License

GPL-3.0, see [LICENSE](LICENSE).

## Acknowledgments

- [Omarchy](https://omarchy.org) for the desktop, its shell conventions and the
  `omarchy` CLI this widget installs through.
- [Quickshell](https://quickshell.org) for the QML shell toolkit and its
  `BarWidget`, `PopupCard`, `FileView` and `IpcHandler` APIs.
