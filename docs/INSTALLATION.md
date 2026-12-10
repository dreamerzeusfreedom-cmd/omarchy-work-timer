# Installation

The timer is an Omarchy shell plugin. There is nothing to build and no service
to enable: `omarchy-shell` loads the widget, and the widget comes and goes with
the shell.

## Requirements

| Requirement | Why |
| --- | --- |
| Omarchy with its Quickshell shell (`omarchy-shell`, `omarchy`) | the plugin is loaded by the shell, not by Waybar |
| `quickshell` on `PATH` | install and uninstall check for it |
| `jq` | `install.sh` reads `shell.json` to decide whether the widget is placed |
| `node` | only for the test suites; not needed to run the widget |

`install.sh` stops with a message naming the missing tool, so a bare
`./install.sh` is a safe way to check the requirements.

## Dependencies

None beyond the list above and Omarchy itself. The QML imports (`Quickshell`,
`qs.Commons`, `qs.Ui`) ship with the shell; `Model.js` is plain JavaScript with
no imports.

## Install from source

```bash
git clone https://github.com/dreamerzeusfreedom-cmd/omarchy-work-timer omarchy-worktimer
cd omarchy-worktimer
chmod +x install.sh uninstall.sh
./install.sh --dry-run
./install.sh
```

`--dry-run` writes nothing, creates no folder and does not touch the bar. It
prints the target folder, whether the widget is already on the bar, and that
the shell would restart.

`./install.sh` then:

1. replaces `~/.config/omarchy/plugins/toutankhamoun.worktimer/` as a whole
   (files dropped by a newer version cannot linger),
2. copies `manifest.json`, `BarWidget.qml`, `Model.js` and `i18n/*.json`,
3. runs `omarchy plugin validate` on the deployed folder,
4. asks the shell to rescan plugins, then calls
   `omarchy bar put toutankhamoun.worktimer --section left` in a short retry
   loop, because a widget can only be placed once the shell has scanned it,
5. runs `omarchy-restart-shell`, the only way the new QML is read from disk
   (see [Troubleshooting](#troubleshooting)).

A widget that is already on the bar keeps its position; `omarchy bar put`
reports that instead of moving it. The first run starts a work session
immediately.

Paths can be redirected the usual way: `XDG_CONFIG_HOME` for the plugin and the
bar layout, `XDG_STATE_HOME` for the session history.

## Launching

Nothing to launch. The widget appears on the bar when the shell starts. If it is
not on the bar, add it:

```bash
omarchy bar put toutankhamoun.worktimer --section left
```

To move it later:

```bash
omarchy bar move toutankhamoun.worktimer --section right
```

To check that the IPC target is live:

```bash
omarchy-shell toutankhamoun.worktimer toggle
```

## Updating

```bash
cd omarchy-worktimer
git pull
./install.sh
```

The plugin folder is replaced, so stale files from the previous version go away.
Session history lives outside the plugin folder and is preserved.

## Uninstallation

```bash
./uninstall.sh            # removes the widget, keeps session history
./uninstall.sh --purge    # also deletes ~/.local/state/omarchy/worktimer
```

The script disables and removes the plugin through the `omarchy` CLI, deletes the
plugin folder, and removes the `.toutankhamoun.worktimer.bak.<stamp>` copies that
`omarchy plugin remove` leaves behind for a plain folder. It then says whether
the history was kept or deleted.

If you installed by copying the folder by hand:

```bash
omarchy plugin disable toutankhamoun.worktimer
omarchy plugin remove toutankhamoun.worktimer --yes
```

For a plain folder with no `.git`, `omarchy plugin remove` moves it aside as
`.toutankhamoun.worktimer.bak.<stamp>` rather than deleting it; remove that copy
yourself.

## Troubleshooting

**The widget is not on the bar.** Check that the folder exists at
`~/.config/omarchy/plugins/toutankhamoun.worktimer/` and that
`omarchy plugin validate` accepts it. Then run
`omarchy bar put toutankhamoun.worktimer --section left` and
`omarchy-restart-shell`.

**An edit to the QML does nothing.** The shell watches the plugin folder and logs
`Local plugin changed`, but it then rebuilds the widget from the QML it already
compiled, so the edit stays invisible until the process restarts.
`omarchy-shell shell rescanPlugins` does not help either. This is a known shell
bug (omacom/omarchy#6981), not something this plugin can fix. Run
`omarchy-restart-shell`.

**A new IPC command is missing.** Quickshell reads the IPC target's command list
at shell startup. Restart the shell after upgrading the plugin.

**`install.sh` says it could not put the widget on the bar.** The shell has to
scan the freshly copied plugin before it can place it; the script already
retries for about ten seconds. If it still fails, run it again once, or place
the widget by hand with `omarchy bar put`.

**The shell refuses to restart.** `omarchy-restart-shell` declines while the
session is locked or when Hyprland cannot be reached. The install is otherwise
complete; run `omarchy-restart-shell` after unlocking.

**No notifications.** Check `notify` is not `false`, and that
`omarchy-notification-send` works from a terminal. Notifications are sent only
when Pomodoro is on (a block ended) or when the daily goal is reached.

**Times look wrong after a resume.** They should not: a tick or save more than a
minute late is dropped as a sleep gap. If the shell was frozen longer than the
ten-second autosave without a gap, only the open session can be affected, and
its history entries are already committed. See
[DEVELOPMENT.md](DEVELOPMENT.md#time-model).
