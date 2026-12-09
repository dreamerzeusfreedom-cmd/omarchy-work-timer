#!/usr/bin/env bash

# Remove the timer from the bar and from ~/.config/omarchy/plugins.
# Session history is kept unless --purge is passed.
set -euo pipefail

ID="toutankhamoun.worktimer"
CONFIG_HOME="${XDG_CONFIG_HOME:-$HOME/.config}"
TARGET_DIR="$CONFIG_HOME/omarchy/plugins/$ID"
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

if command -v omarchy >/dev/null 2>&1; then
  omarchy plugin disable "$ID" >/dev/null 2>&1 || true
  omarchy plugin remove "$ID" --yes >/dev/null 2>&1 || true
fi
rm -rf -- "$TARGET_DIR"

echo "Removed $ID from the bar and the plugin folder."
if (( PURGE )); then
  rm -rf -- "$STATE_DIR"
  echo "Deleted session history at $STATE_DIR."
else
  echo "Kept session history at $STATE_DIR (pass --purge to delete it)."
fi
