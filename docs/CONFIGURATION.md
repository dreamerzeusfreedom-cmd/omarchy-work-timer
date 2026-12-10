# Configuration

There is no config file of the plugin's own. Like every Omarchy bar widget, its
options are stored inline on the widget's entry in the bar layout, and edited
with the `omarchy` CLI.

## Where the settings live

```
~/.config/omarchy/shell.json      # the bar layout, including this widget's entry
```

The entry carries the widget id and its options:

```json
{
  "id": "toutankhamoun.worktimer",
  "pomodoro": true,
  "workMinutes": 25
}
```

Editing that JSON by hand works, but `omarchy bar set` keeps the file valid and
notifies the running shell, so it is the supported route.

```bash
omarchy bar set toutankhamoun.worktimer <key> <value>
```

Values are read live: no restart and no reinstall after a change.

## Settings

| Key | Type | Default | Valid values | Meaning |
| --- | --- | --- | --- | --- |
| `pomodoro` | boolean | `false` | `true`, `false` | End a block at its target: notify, save it, switch mode |
| `workMinutes` | integer | `25` | 1–180 in the settings UI, clamped to 1–600 | Pomodoro work block, in minutes |
| `breakMinutes` | integer | `5` | 1–60 in the settings UI, clamped to 1–600 | Short break, in minutes |
| `longBreakAfter` | integer | `4` | 0–12 | Every Nth work block gets a long break; `0` disables long breaks |
| `longBreakMinutes` | integer | `15` | 1–60 in the settings UI, clamped to 1–600 | Long break, in minutes |
| `dailyGoalHours` | number | `6` | 0–24, halves allowed | Daily work goal in hours; `0` turns the goal off |
| `notify` | boolean | `true` | `true`, `false` | Desktop notifications for block ends and the daily goal |

`dailyGoalHours` is deliberately not rounded, so `7.5` works. The three minute
values are rounded to whole minutes.

## Validation

Every read goes through `Model.settingsFrom()`, so a hand-edited or stale
`shell.json` cannot break the widget:

- a missing key falls back to the default,
- a number outside the range is clamped, not rejected,
- a numeric string (`"30"`) is accepted, since the CLI stores strings,
- an unreadable value (`"abc"`) falls back to the default,
- `true`/`"true"` mean on; anything else means off,
- unknown keys are ignored.

`notify` is the one boolean that defaults to on when absent; every other key
has a plain default.

The same defaults appear twice — in `manifest.json` (`barWidget.defaults` and
the settings `schema`, which the bar's settings surface uses) and in
`Model.DEFAULT_SETTINGS`, which the widget actually applies. Change both
together, and update the table above.

## Examples

```bash
# Classic pomodoro with a long break after four blocks
omarchy bar set toutankhamoun.worktimer pomodoro true
omarchy bar set toutankhamoun.worktimer workMinutes 25
omarchy bar set toutankhamoun.worktimer breakMinutes 5
omarchy bar set toutankhamoun.worktimer longBreakAfter 4
omarchy bar set toutankhamoun.worktimer longBreakMinutes 15

# 50/10 with no long breaks
omarchy bar set toutankhamoun.worktimer workMinutes 50
omarchy bar set toutankhamoun.worktimer breakMinutes 10
omarchy bar set toutankhamoun.worktimer longBreakAfter 0

# A 7.5 hour goal, and no notifications
omarchy bar set toutankhamoun.worktimer dailyGoalHours 7.5
omarchy bar set toutankhamoun.worktimer notify false

# Back to counting up, with no goal row
omarchy bar set toutankhamoun.worktimer pomodoro false
omarchy bar set toutankhamoun.worktimer dailyGoalHours 0
```

## Notes

- Shortening a block below the time already elapsed ends that block on the next
  tick: the session is saved and the mode switches, exactly as if the target had
  been reached.
- Turning `pomodoro` on mid-session does not restart the session. If the elapsed
  time is already past the target, the block ends on the next tick.
- `dailyGoalHours 0` hides the goal row, the streak and the accent in the week
  strip; today's totals and the strip itself stay.
- Settings are per bar surface but shared through the widget id: all monitors
  read the same entry.
