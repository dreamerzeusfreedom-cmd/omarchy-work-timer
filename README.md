# Work & Break Timer for Omarchy

A small work/break timer that lives in the Omarchy bar: a mode icon and the
live session.

```
󰔛 01:24:35
```

The icon is `󰔛` while working and `󰒲` on a break.

Click it for today's work and break totals, the session count, progress
toward a daily goal, the last seven days as one bar per day with the week's
total and the streak of days that reached the goal, and the controls. Right
click switches mode; middle click pauses or resumes. Hovering shows the mode, the live timer
and today's work in a tooltip, and a vertical bar shows the mode icon alone.

## Why not Waybar

This Omarchy release has no Waybar: the bar, notification daemon and panels
all run inside one long-lived Quickshell process, `omarchy-shell`. Installing
Waybar would mean a second, foreign bar. The native way to add a bar item is a
shell plugin, so this is one: a `bar-widget` kind with a `PopupCard`, loaded by
the shell it belongs to, following the theme live. It also means there is no
extra process, no autostart entry and no background service to manage — the
timer starts, stops and reloads with `omarchy-shell`.

## Install

From this checkout:

```bash
chmod +x install.sh uninstall.sh
./install.sh --dry-run   # what it would do, without doing it
./install.sh
```

`--dry-run` writes nothing. It prints the folder it would create or replace,
whether the widget is already on the bar (a placed widget keeps its position),
and that the shell would restart.

It copies the plugin to `~/.config/omarchy/plugins/toutankhamoun.worktimer/`,
validates the manifest, puts the widget on the left of the bar if it is not
on the bar already (one that is already placed keeps its spot), and then
restarts the shell, because that is the only way a plugin's QML is read from
disk again (see the next paragraph). The deployed folder is replaced whole each
time, so no file from an older version is left behind. The bar and wallpaper
are away for a moment during the restart. The first run starts a work session
immediately.

To put it elsewhere on the bar afterwards:

```bash
omarchy bar move toutankhamoun.worktimer --section right
```

After editing the plugin, run `omarchy-restart-shell`. The shell watches the
plugin folder and logs `Local plugin changed`, but it then rebuilds the widget
from the QML it already compiled, so the edit is invisible until the process
restarts. `omarchy-shell shell rescanPlugins` does not help either. This is a
known shell bug (omacom/omarchy#6981), not something this plugin can fix. The
IPC command list is also fixed at shell startup (see Keyboard shortcut), so
one restart covers both.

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

Clicking outside closes the card. Closing it never stops the clock: the
running session is kept by the shell and the bar label is the same timer.

## Keyboard shortcut

The timer is drivable over the shell's IPC, without opening the card:

```bash
omarchy-shell toutankhamoun.worktimer toggle       # show or hide the card
omarchy-shell toutankhamoun.worktimer open
omarchy-shell toutankhamoun.worktimer close
omarchy-shell toutankhamoun.worktimer startWork    # saves the session that ended
omarchy-shell toutankhamoun.worktimer startBreak
omarchy-shell toutankhamoun.worktimer togglePause  # pause or resume
omarchy-shell toutankhamoun.worktimer stop         # saves and parks the timer
```

Bind any of them in `~/.config/hypr/bindings.lua`, for example:

```lua
o.bind("SUPER + SHIFT + T", "Work timer", "omarchy-shell toutankhamoun.worktimer toggle")
o.bind("SUPER + SHIFT + W", "Start work", "omarchy-shell toutankhamoun.worktimer startWork")
```

Quickshell reads its IPC target list when the shell starts. Restart the shell
once after the first install (`omarchy-restart-shell`), and again after
changing the commands in the handler: a plugin reload keeps an existing target
visible but does not add new functions to it. Only the first bar surface
registers the target, so several monitors do not clash.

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
| `notify` | `true` | Desktop notification when a Pomodoro block ends |

With Pomodoro off (the default) the timer simply counts up, and switching is
manual. With it on, the card shows the time left in the current block, every
fourth work block is followed by the long break instead of the short one, and
the long break closes the cycle.

## Data

One file, written atomically by Quickshell's `FileView`:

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
  "history": [
    { "day": "2026-12-09", "mode": "work", "start": 1765295000000, "end": 1765298000000, "seconds": 3000 }
  ],
  "savedAt": 1765300000000
}
```

`rev` counts writes and `savedAt` is when the snapshot was taken: restoring
re-anchors the running session there, so shell downtime is never credited.
The folder is created private (`0700`), which keeps the state out of reach of
other users.

- The running session is a base plus a wall-clock anchor, not a counter, so
  every bar surface on every monitor shows the same figure and a save never
  makes it jump.
- The state is folded into the file every 10 seconds and on every transition
  (pause, resume, switch, reset, stop, widget teardown). If the shell is killed
  outright, at most the last 10 seconds of the open session are lost; history
  entries are already committed.
- Restoring never credits time the shell was not running, and a tick or a
  save that arrives more than a minute late is treated the same way: the
  machine was suspended, so the figure is folded at the last tick seen and
  re-anchored, and the sleep is left out of the session. Both the one-second
  tick and the ten-second save check for the gap, since after a resume either
  of them can be the first timer to run; whichever it is drops the sleep, and
  the session carries on from the last tick.
- `cycle` counts work blocks finished toward the next long break; a snapshot
  without it (written before long breaks existed) starts a fresh cycle.
- Midnight splits a session: the part before midnight is saved to that day,
  the rest starts a new one.
- History keeps 92 days (at most 1200 sessions), in system local time. A
  single session is capped at 7 days, and shorter than a second is not saved.
- Multiple monitors sync through the file: a newer revision is adopted, an
  older one is ignored, and only the first bar surface sends notifications.

## Checks

The state rules are pure JavaScript and run under node, with no desktop. The
second suite guards the popup wiring (binding ownership, `close()`, the click
and IPC paths) by reading the QML source, because it needs no synthetic
pointer:

```bash
node tests/model.test.js
node tests/popup-contract.test.js
```

The manifest and the QML both have to pass the shell's own tools, and the
widget can be rendered offscreen without touching the bar:

```bash
omarchy plugin validate .
omarchy agent look plugin .        # offscreen render, prints QML errors
```

Files: `BarWidget.qml` (widget, clock, IPC), `Model.js` (pure state rules),
`tests/` (the two suites above), `i18n/en.json` (strings), `manifest.json`,
`install.sh`, `uninstall.sh`, `LICENSE`.

## Theme and language

Colors, radius, spacing and typography come from `qs.Commons.Style` and
`Commons.Color`, so the widget follows the current Omarchy theme, wallpaper
palette and `omarchy toggle animations`. Strings are read through
`Commons.Translations` from `i18n/en.json`; add `i18n/<language>.json` beside
it (the file names are Omarchy's language codes) and it follows Setup >
Region > Language live.

## Uninstall

```bash
./uninstall.sh            # removes the widget, keeps session history
./uninstall.sh --purge    # also deletes the state and history
```

If you copied the plugin folder by hand instead, `omarchy plugin disable
toutankhamoun.worktimer` takes it off the bar and `omarchy plugin remove
toutankhamoun.worktimer --yes` unloads it. For a plain folder with no `.git`
that command moves the folder aside as `.toutankhamoun.worktimer.bak.<stamp>`
rather than deleting it, so remove that copy yourself; `uninstall.sh` does it
for you.
