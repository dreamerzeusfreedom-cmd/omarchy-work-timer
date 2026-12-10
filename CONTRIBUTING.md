# Contributing

Thanks for helping. This is a small widget and it is meant to stay small: the
most useful contributions are bug reports with a reproduction, translations,
themes that expose layout problems, and focused fixes.

## Before you start

Open an issue first for anything larger than a fix or a translation, so the
approach can be agreed on before code exists. For behaviour changes in the timer
rules, say which rule and what the current and wanted behaviour is.

## Fork and branch

Fork the repository, then work on a branch of your own — never on `main`:

```bash
git clone https://github.com/<you>/omarchy-work-timer
cd omarchy-work-timer
git switch -c fix/teardown-gap
```

Branch names, by intent:

| Prefix | For |
| --- | --- |
| `fix/` | a bug in existing behaviour |
| `feat/` | a new user-visible capability |
| `docs/` | README, `docs/`, comments |
| `test/` | test coverage without behaviour change |
| `chore/` | tooling, CI, dependency-free housekeeping |

One topic per branch. Keep the history readable; a fixup commit is fine while
reviewing, and every commit should leave the tests passing.

## Development environment

An Omarchy machine with `node` is all you need. There is no build step, no
package manager step and no dependency to install. See
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for the architecture, the state
format and the time model.

To see a change on the bar:

```bash
./install.sh
```

The shell has to restart to load new QML (a known shell bug, omacom/omarchy#6981);
`./install.sh` does that for you. `omarchy agent look plugin .` renders the
widget offscreen and reports QML errors without touching your bar.

## Coding conventions

- Plain JavaScript in `Model.js`, QML in `BarWidget.qml`. No new dependency, no
  new background process, no extra stat.
- Time and state rules belong in `Model.js` as pure functions that take `now` as
  an argument. Never read the clock inside a rule.
- Comments explain why a rule exists. Match the surrounding tone: full
  sentences, no changelog in a comment.
- UI text goes through `strings.t()` with the key added to `i18n/en.json`; never
  inline English in the QML.
- Colors, radii, spacing and font sizes come from `Style`, `Commons.Color` and
  `Util.alpha`, so the widget follows the theme and the user's font size.
- Keep the widget calm: one loud element per surface, no animation that does not
  explain a state change.

## Testing expectations

Run both suites before opening a pull request:

```bash
node tests/model.test.js
node tests/popup-contract.test.js
omarchy plugin validate .
```

- A new rule in `Model.js` needs checks in `tests/model.test.js`, including the
  edge case that motivated it.
- A new entry point, binding or IPC command needs a check in
  `tests/popup-contract.test.js`.
- A change to the manifest or the settings schema needs
  `omarchy plugin validate .` to pass.
- Say what you ran. If something could not be tested (a click path, a suspend
  cycle), say that plainly in the pull request rather than implying coverage.

The CI workflow runs both suites plus a JSON parse and `bash -n` on the scripts.
It cannot run `omarchy` commands, so the plugin validation stays local.

## Commits

- Imperative subject, around 70 characters: *Drop the sleep from an autosave that
  lands after it*.
- A short body explaining why, when the subject is not enough.
- No generated noise, no unrelated formatting.

## Pull requests

- Target `main` and describe the change, not the journey.
- Include what you tested and how, and paste the failing case for a bug fix.
- Screenshots are welcome for visual changes; crop them to the card or the bar
  button as `docs/assets/` does.
- Add a `CHANGELOG.md` entry for user-visible changes, under an `Unreleased`
  heading if there is not one yet.
- Expect review comments about scope: new settings and new surfaces need a
  reason, because every one of them is another thing to keep working.

## Reporting bugs

Include:

- what the card and the bar showed, and what you expected,
- whether Pomodoro was on, and the relevant settings
  (`omarchy bar get toutankhamoun.worktimer workMinutes`, one key at a time, or
  the widget's entry in `~/.config/omarchy/shell.json`),
- any relevant lines from the shell log, which lives at
  `/run/user/$UID/quickshell/by-id/*/log.qslog`,
- whether the problem survives `omarchy-restart-shell`.

Never paste the contents of your state file if you consider your working hours
private: a description of the totals that looked wrong is enough.

## License

By contributing you agree that your work is released under the project's license,
GPL-3.0 (see [LICENSE](LICENSE)).
