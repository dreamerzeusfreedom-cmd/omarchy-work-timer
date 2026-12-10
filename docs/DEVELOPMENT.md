# Development

## Architecture

The plugin is one bar widget: `BarWidget.qml`, backed by `Model.js`, a plain
JavaScript file with no Qt imports. That split is the whole design:

- `Model.js` holds every rule about time and state as pure functions
  (`elapsedSeconds`, `fold`, `skipGap`, `rollover`, `startSession`, `pause`,
  `stopTracking`, statistics, formatting). It is loaded as a QML module
  (`import "Model.js" as Model`) and also under `node`, so the tests exercise
  the same code the widget runs.
- `BarWidget.qml` owns the outside world: the state file, the clock, the IPC
  target, the bar button, the popup card and the strings.

There is no daemon, no C++ and no build step. The shell process instantiates the
QML; everything the widget needs is in the five files it ships.

```
BarWidget.qml     widget: bar button, card, timers, file I/O, IPC
Model.js          pure state and time rules
i18n/en.json      strings, read through Commons.Translations
manifest.json     id, kind, bar defaults, settings schema
tests/            model.test.js, popup-contract.test.js
```

## The pieces of the widget

| Piece | Role |
| --- | --- |
| `timerState` | the current state object, the single source of truth for the surface |
| `stateFile` (`FileView`) | writes atomically, watches the file, adopts newer revisions |
| `initProc` (`Process`) | creates the state folder (`umask 077`) and an empty `{}` file |
| 1 s `Timer` | repaints the label; the figure is computed, not counted |
| 10 s `Timer` | folds the state to disk, leader only |
| `IpcHandler` | one target, `enabled: isLeader`, the command list |
| `WidgetButton` | bar label, tooltip, click handling |
| `PopupCard` | the card, dismissed through `root.close()` |

Two details are load-bearing:

- `PopupCard` is opened with a binding (`open: root.popupOpen`) and dismissed
  through the owner's `close()`. Assigning `open` anywhere breaks the binding and
  the card never reopens; `tests/popup-contract.test.js` guards that.
- Every bar surface mounts a copy of the widget. The first one
  (`root.isLeader`) is the only one that autosaves, notifies and answers IPC; the
  others only render and adopt newer revisions from the file.

## Time model

A session is `elapsedBase` plus an absolute anchor:

```js
elapsed = elapsedBase + (now - anchorMs) / 1000     // while running
```

Nothing counts seconds, so nothing drifts. `fold(state, now)` moves the anchor to
`now` and leaves the displayed figure unchanged, which is what makes a save
invisible. `pause` folds and clears `running`; `resume` folds and sets it again.

Sleep and suspend are handled in two places, because either timer can be the
first thing to run after a resume:

- `isSuspendGap(lastMs, now)` is true when more than `SUSPEND_GAP_MS` (sixty
  seconds) passed between two ticks.
- `skipGap(state, lastMs, now)` folds at the last tick seen and re-anchors to
  `now`, so the sleep is left out of the session.
- `foldLate(state, lastMs, now)` picks between `skipGap` and `fold`. The 1 s
  tick, the 10 s autosave and teardown (`saveOnExit`) all use it.

`normalizeState` is the other half: a snapshot describes the moment it was
written, so restoring re-anchors a running session there and never credits shell
downtime. It also clamps every field, drops unreadable history entries, trims
history older than 92 days and brings the state up to today if midnight passed.

## State file

```
~/.local/state/omarchy/worktimer/state.json
```

```json
{
  "version": 2,
  "rev": 7,
  "mode": "work",
  "tracking": true,
  "running": true,
  "elapsedBase": 412.5,
  "anchorMs": 1765300000000,
  "sessionStartMs": 1765299587500,
  "cycle": 2,
  "day": "2026-12-09",
  "goalDay": "2026-12-09",
  "history": [
    { "day": "2026-12-09", "mode": "work", "start": 1765295000000, "end": 1765298000000, "seconds": 3000 }
  ],
  "savedAt": 1765300000000
}
```

| Field | Meaning |
| --- | --- |
| `version` | schema version, `2`; unknown snapshots are normalized, not rejected |
| `rev` | write counter; a lower revision is an older surface and is ignored |
| `mode` | `"work"` or `"break"` |
| `tracking` | the timer is running or paused (as opposed to stopped) |
| `running` | not paused and not stopped |
| `elapsedBase`, `anchorMs` | the session, see [Time model](#time-model) |
| `sessionStartMs` | start of the open session, used for history entries |
| `cycle` | work blocks finished toward the next long break |
| `day` | the calendar day the open session belongs to |
| `goalDay` | the day the goal notification was last sent |
| `history` | saved sessions: `day`, `mode`, `start`, `end`, `seconds` |
| `savedAt` | when the snapshot was taken |

Guarantees: history is capped at 1200 entries and 92 days, a single session at
seven days, and entries under a second are not stored. The folder is created
private (`0700`) and the file is written atomically by `FileView`.

## Dependencies

None to install. The QML imports ship with the shell:

```
QtQuick, Quickshell, Quickshell.Io, qs.Commons, qs.Ui
```

`node` is only used by the tests, and `jq` only by the install and uninstall
scripts.

## Development environment

Any Omarchy machine is enough. There is no compiler, no package manager step and
no lockfile.

```bash
git clone https://github.com/dreamerzeusfreedom-cmd/omarchy-work-timer omarchy-worktimer
cd omarchy-worktimer
node tests/model.test.js
```

## Running it locally

```bash
./install.sh           # copy, place on the bar, restart the shell
```

After editing the QML, install again (or copy the files by hand) and restart the
shell — a rescan reuses the QML it already compiled, which is a known shell bug
(omacom/omarchy#6981) and not something the plugin can work around.

Two tools check the widget without touching your bar:

```bash
omarchy plugin validate .        # manifest and QML, as the shell sees them
omarchy agent look plugin .      # offscreen render, prints QML errors and a screenshot
```

`omarchy agent look plugin . --out file.png` writes a picture of the bar button;
`--set property=value` overrides a widget property for the render.

## Tests

```bash
node tests/model.test.js
node tests/popup-contract.test.js
```

`model.test.js` loads `Model.js` in a `vm` context with only `Date`, `JSON`,
`Math`, `String`, `Number`, `isFinite` and `Array`, then checks formatting,
session transitions, midnight split, restore, suspend gaps, Pomodoro cycles,
statistics, the week strip, day summaries and the daily-goal marker. It needs no
desktop and no Qt.

`popup-contract.test.js` reads `BarWidget.qml` as text and asserts the wiring
that no unit test can see: `close()` exists exactly once and clears the shared
flag, nothing assigns over `open`, the bar button's three click paths, the week
strip's day picker, the model bindings for gap and goal handling, and that every
IPC command is present under the plugin id. It is source-level on purpose: it
needs no synthetic pointer.

Both print `ALL OK` and exit non-zero on failure. CI runs both, plus a JSON and
shell-syntax check.

## Conventions

- Comments explain why a rule exists, not what the line does.
- New behaviour that is time or state related belongs in `Model.js`, with a
  check in `model.test.js`.
- New UI wiring that matters (a new entry point, a new binding) belongs in
  `popup-contract.test.js`.
- Strings go in `i18n/en.json` and are read with `strings.t()`, never inlined.
- Colors, spacing, radii and font sizes come from `Style` and `Commons.Color`
  so the widget follows the theme and the user's font size.
- No new process, no polling outside the two timers, no dependency.

## Performance

The widget adds no process and no file of its own beyond the state file. The
one-second timer recomputes the derived figures and repaints a label; those
figures walk the in-memory history in a single pass (`dayTotals`) instead of once
per day, so a repaint costs O(sessions) and sessions are capped at 1200. The
ten-second timer writes one small file. Both timers stop while the session is
paused or stopped, so an idle widget only watches the state file.

## Contributing

See [CONTRIBUTING.md](../CONTRIBUTING.md).
