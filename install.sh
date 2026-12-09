#!/usr/bin/env bash

# Install the Work & Break Timer as an Omarchy shell plugin and put it on the
# bar's left section. Nothing runs as a separate daemon: the long-lived
# omarchy-shell process loads the widget, and it comes back with the shell.
set -euo pipefail

ID="toutankhamoun.worktimer"
SOURCE_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
CONFIG_HOME="${XDG_CONFIG_HOME:-$HOME/.config}"
TARGET_DIR="$CONFIG_HOME/omarchy/plugins/$ID"

fail() {
  echo "worktimer: $*" >&2
  exit 1
}

for tool in omarchy omarchy-shell quickshell jq; do
  command -v "$tool" >/dev/null 2>&1 || fail "$tool is missing; this plugin is for Omarchy's own bar"
done
[[ -f "$SOURCE_DIR/manifest.json" ]] || fail "run this from the plugin checkout"

mkdir -p "$TARGET_DIR/i18n"
install -m 0644 "$SOURCE_DIR/manifest.json" "$SOURCE_DIR/BarWidget.qml" "$SOURCE_DIR/Model.js" "$TARGET_DIR/"
install -m 0644 "$SOURCE_DIR"/i18n/*.json "$TARGET_DIR/i18n/"

omarchy plugin validate "$TARGET_DIR"
omarchy bar put "$ID" --section left

# The shell cannot pick up a plugin's changed QML on its own: it re-instantiates
# the code it already compiled, however many times it rescans the folder
# (omacom/omarchy#6981). Only a fresh process reads the files just installed, so
# finish with a restart instead of a rescan. It waits for the new shell to
# answer, but it refuses while the session is locked or if Hyprland is out of
# reach, so a refusal is reported rather than fatal.
if ! omarchy-restart-shell; then
  echo "worktimer: the shell did not restart; run omarchy-restart-shell to load the plugin." >&2
fi

cat <<EOF

Installed $ID on the left of the bar.

  Click the timer   open work and break totals
  Right click       switch Work / Break (saves the session that ended)
  Middle click      pause or resume
  Keyboard          omarchy-shell $ID toggle

State and session history: ~/.local/state/omarchy/worktimer/state.json
Turn on Pomodoro:         omarchy bar set $ID pomodoro true
Change the goal:          omarchy bar set $ID dailyGoalHours 6
EOF
