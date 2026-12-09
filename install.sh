#!/usr/bin/env bash

# Install the Work & Break Timer as an Omarchy shell plugin and put it on the
# bar's left section. Nothing runs as a separate daemon: the long-lived
# omarchy-shell process loads the widget, and it comes back with the shell.
set -euo pipefail

ID="toutankhamoun.worktimer"
SOURCE_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
CONFIG_HOME="${XDG_CONFIG_HOME:-$HOME/.config}"
TARGET_DIR="$CONFIG_HOME/omarchy/plugins/$ID"
STATE_DIR="${XDG_STATE_HOME:-$HOME/.local/state}/omarchy/worktimer"
SHELL_CONFIG="$CONFIG_HOME/omarchy/shell.json"
DRY_RUN=0

fail() {
  echo "worktimer: $*" >&2
  exit 1
}

for arg in "$@"; do
  case "$arg" in
  -n | --dry-run) DRY_RUN=1 ;;
  -h | --help)
    echo "Usage: ./install.sh [--dry-run]"
    echo "  --dry-run  report what would change and touch nothing"
    exit 0
    ;;
  *)
    echo "unknown option: $arg" >&2
    exit 1
    ;;
  esac
done

for tool in omarchy omarchy-shell quickshell jq; do
  command -v "$tool" >/dev/null 2>&1 || fail "$tool is missing; this plugin is for Omarchy's own bar"
done
[[ -f "$SOURCE_DIR/manifest.json" ]] || fail "run this from the plugin checkout"

if (( DRY_RUN )); then
  if [[ -d $TARGET_DIR ]]; then
    folder="replace the installed copy in $TARGET_DIR"
  else
    folder="create $TARGET_DIR"
  fi
  translations=0
  for file in "$SOURCE_DIR"/i18n/*.json; do
    [[ -e $file ]] || continue
    translations=$((translations + 1))
  done
  if jq -e --arg id "$ID" 'any(.bar.layout[]?[]?; .id == $id)' "$SHELL_CONFIG" >/dev/null 2>&1; then
    bar="already on the bar; its position is kept"
  else
    bar="not on the bar; would be put in the left section"
  fi
  cat <<EOF
worktimer: dry run, nothing is changed

  plugin folder  $folder
                 manifest.json, BarWidget.qml, Model.js, $translations translation file(s)
  bar            $bar
  shell          would restart, the only way a plugin's QML is read from disk again
EOF
  exit 0
fi

# Copy the checkout as it is: a file a newer version dropped would otherwise
# stay behind in the deployed folder and could still be imported. Nothing else
# lives there (the timer's state is under ~/.local/state).
rm -rf -- "$TARGET_DIR"
mkdir -p "$TARGET_DIR/i18n"
install -m 0644 "$SOURCE_DIR/manifest.json" "$SOURCE_DIR/BarWidget.qml" "$SOURCE_DIR/Model.js" "$TARGET_DIR/"
install -m 0644 "$SOURCE_DIR"/i18n/*.json "$TARGET_DIR/i18n/"

omarchy plugin validate "$TARGET_DIR"

# The shell can only place a widget it has already scanned for, and that folder
# appeared a moment ago. Ask for a scan instead of racing the folder watcher;
# while a scan runs, put answers "not ready" and omarchy bar retries by itself,
# but an id the scan has not listed yet comes back as a plain failure.
# A scan registers the widget, which is all that is needed here: it cannot load
# the plugin's QML, and the restart below does that.
omarchy-shell shell rescanPlugins >/dev/null 2>&1 || true
placed=0
for _ in {1..50}; do
  if placed_output=$(omarchy bar put "$ID" --section left 2>&1); then
    placed=1
    break
  fi
  sleep 0.2
done
(( placed )) || fail "could not put $ID on the bar: ${placed_output:-no answer from the shell}"
echo "$placed_output"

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

Installed $ID on the bar.

  Click the timer   open work and break totals
  Right click       switch Work / Break (saves the session that ended)
  Middle click      pause or resume
  Keyboard          omarchy-shell $ID toggle

State and session history: $STATE_DIR/state.json
Turn on Pomodoro:         omarchy bar set $ID pomodoro true
Change the goal:          omarchy bar set $ID dailyGoalHours 6
EOF
