#!/usr/bin/env bash

# Remove the timer from the bar and from ~/.config/omarchy/plugins.
# Session history is kept unless --purge is passed.
set -euo pipefail

ID="toutankhamoun.worktimer"
CONFIG_HOME="${XDG_CONFIG_HOME:-$HOME/.config}"
PLUGINS_DIR="$CONFIG_HOME/omarchy/plugins"
TARGET_DIR="$PLUGINS_DIR/$ID"
STATE_DIR="${XDG_STATE_HOME:-$HOME/.local/state}/omarchy/worktimer"
PURGE=0

for arg in "$@"; do
  case "$arg" in
  --purge) PURGE=1 ;;
  -h | --help)
    echo "Usage: ./uninstall.sh [--purge]"
    exit 0
    ;;
  *) echo "unknown option: $arg" >&2; exit 1 ;;
  esac
done

had_plugin=0
if [[ -e $TARGET_DIR ]]; then had_plugin=1; fi

if command -v omarchy >/dev/null 2>&1; then
  omarchy plugin disable "$ID" >/dev/null 2>&1 || true
  omarchy plugin remove "$ID" --yes >/dev/null 2>&1 || true
fi
rm -rf -- "$TARGET_DIR"

# omarchy plugin remove only deletes a git clone or a link; a plain folder like
# this one is moved aside as .<id>.bak.<timestamp>. Those are this plugin's own
# old files, so an uninstall should not leave them in the plugins folder.
for backup in "$PLUGINS_DIR/.$ID".bak.*; do
  [[ -e $backup ]] || continue
  rm -rf -- "$backup"
  echo "Deleted leftover copy $backup"
done

if (( had_plugin )); then
  echo "Removed $ID from the bar and the plugin folder."
else
  echo "$ID was not installed; nothing to remove."
fi
if (( PURGE )); then
  rm -rf -- "$STATE_DIR"
  echo "Deleted session history at $STATE_DIR."
else
  echo "Kept session history at $STATE_DIR (pass --purge to delete it)."
fi
