# Usage

The widget has two surfaces: the label on the bar, and the card that opens
under it. Both read the same state, so the card can be closed without stopping
the clock.

```
󰔛 01:24:35
```

`󰔛` means work, `󰒲` means break. The label is dimmed while paused or stopped. A
vertical bar shows the icon alone; the tooltip carries the mode, the live clock
and today's work.

## Starting a work session

Open the card (left click) and press **Work**, or right-click the bar label to
switch to the other mode, or:

```bash
omarchy-shell toutankhamoun.worktimer startWork
```

Starting a mode saves the session that was running, then starts the new one at
zero. The first run after install already starts a work session, so **Work** is
only needed after a **Stop** or after a break.

## Starting a break

**Break** in the card, right click on the bar, or
`omarchy-shell toutankhamoun.worktimer startBreak`. A break is tracked and
counted separately; it never counts toward the daily goal or the streak.

With Pomodoro on, breaks start by themselves when a work block reaches its
target, and a long break replaces the short one every Nth block.

## Pausing and resuming

Middle click the bar, **Pause** in the card, or
`omarchy-shell toutankhamoun.worktimer togglePause`. A paused session keeps its
figure: the time spent paused is not added when it resumes, and the session is
not saved or closed. The bar label and the clock dim while paused.

## Resetting

**Reset** discards the current session and starts the same mode again at zero.
Time already saved to history stays, and today's totals keep what was committed
before the reset. Use it when the last minutes were not work; use **Stop** when
the session should be counted and the timer parked.

## Stopping

**Stop** saves the session, then parks the timer: nothing runs, the bar label
dims, and the card says *Stopped*. Today's totals keep what was saved. Start a
mode to run again.

## Understanding the statistics

The card's three columns are today:

| Column | What it counts |
| --- | --- |
| Work today | work time saved today, plus the open work session |
| Break today | break time saved today, plus the open break |
| Sessions | work sessions saved today, plus the open one if it is past zero |

A session becomes a history entry when it ends: switching mode, stopping,
finishing a Pomodoro block, or midnight passing. Pausing does not create an
entry; resetting throws the current one away. Sessions shorter than a second are
not saved.

Below the columns, **Daily goal** shows today's work against the goal and a bar
filled in proportion to it: a half-filled bar is half the goal, and a full bar
is the goal met. Set `dailyGoalHours 0` to hide the goal row.

## The week strip

**Last 7 days** draws one bar per day, oldest first, ending today. Bars are
scaled against the busiest day in the week, not against the goal, so the shape
of the week stays readable whatever the goal is. A day that reached the goal is
drawn in the accent color. The header shows the week's total, and the streak of
days in a row that reached the goal, counting back from today; a day still in
progress does not break the run.

Click a bar to read that day under the strip:

```
Wed 9 Dec · 3h 25m work · 1h 51m break · 14 sessions
```

Click the same bar again, or open the card later, to clear it.

## Managing the daily goal

```bash
omarchy bar set toutankhamoun.worktimer dailyGoalHours 6      # six hours
omarchy bar set toutankhamoun.worktimer dailyGoalHours 7.5    # halves are fine
omarchy bar set toutankhamoun.worktimer dailyGoalHours 0      # no goal
```

The goal applies per calendar day in local time. The first time today's work
reaches it, a notification is sent once; it is not repeated that day, and a
restart does not repeat it either.

## Notifications

| Event | Notification | When |
| --- | --- | --- |
| A work block reaches its target | *Break time* (short or long break) | Pomodoro on, `notify` on |
| A break reaches its target | *Back to work* | Pomodoro on, `notify` on |
| The daily goal is first reached | *Daily goal reached* | goal above zero, `notify` on |

Only one bar surface sends notifications, so several monitors do not produce
duplicates. Turn them off with
`omarchy bar set toutankhamoun.worktimer notify false`.

## Pomodoro

With `pomodoro true` the card shows the time left in the current block, the
clock counts the block up, and a thin line under it fills as the block runs. At
the target the block is saved, the next one starts in the opposite mode, and a
work block counts toward the next long break. The long break closes the cycle.

## Keyboard and IPC

Every action is available over the shell's IPC:

| Command | Effect |
| --- | --- |
| `toggle` | show or hide the card |
| `open` / `close` | show / hide the card |
| `startWork` | save the running session, start work at zero |
| `startBreak` | save the running session, start a break at zero |
| `togglePause` | pause or resume |
| `reset` | discard the current session, keep the totals |
| `stop` | save the session and park the timer |

```bash
omarchy-shell toutankhamoun.worktimer toggle
```

Bind them in `~/.config/hypr/bindings.lua`:

```lua
o.bind("SUPER + SHIFT + T", "Work timer", "omarchy-shell toutankhamoun.worktimer toggle")
o.bind("SUPER + SHIFT + W", "Start work", "omarchy-shell toutankhamoun.worktimer startWork")
o.bind("SUPER + SHIFT + B", "Start break", "omarchy-shell toutankhamoun.worktimer startBreak")
o.bind("SUPER + SHIFT + P", "Pause timer", "omarchy-shell toutankhamoun.worktimer togglePause")
```

The command list is read when the shell starts, so restart the shell after
installing or after the plugin gains a command.

Inside the card there are no single-key shortcuts: it has no focus of its own,
which keeps it from stealing keys from the window underneath.

## Where the time goes

Session history is kept in `~/.local/state/omarchy/worktimer/state.json` for 92
days, at most 1200 sessions. Nothing is sent anywhere; the file never leaves the
machine.
