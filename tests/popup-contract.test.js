// The popup's open/close wiring, checked against the source without a desktop.
// The bug this guards: PopupCard's outside-click dismissal calls
// owner.close(); without that method it assigns `open = false` itself and
// breaks the `open: root.popupOpen` binding, after which the card never
// reopens. Run with:
//   node tests/popup-contract.test.js
const fs = require("fs")
const path = require("path")

const source = fs.readFileSync(path.join(__dirname, "..", "BarWidget.qml"), "utf8")

let failures = 0
function check(name, ok, detail) {
  if (!ok) {
    failures++
    console.log("  FAIL " + name + (detail ? ": " + detail : ""))
  } else {
    console.log("  ok   " + name)
  }
}

function count(re) {
  return (source.match(re) || []).length
}

console.log("\nthe card hands dismissal back to its owner")
check("root defines exactly one close()",
  count(/^ {2}function close\(\) \{/gm) === 1)
check("close() clears the shared flag",
  /^ {2}function close\(\) \{\s*\n\s*root\.popupOpen = false\s*\n\s*\}/m.test(source))
check("the card names the widget as owner", /owner:\s*root\b/.test(source))
check("the card is opened through the flag binding", /open:\s*root\.popupOpen\b/.test(source))

console.log("\nthe binding is never assigned over")
check("nothing assigns card.open",
  !/[A-Za-z_$][\w.]*\.open\s*=/.test(source),
  "found an imperative .open assignment")
check("nothing assigns root.open",
  !/\broot\.open\s*=/.test(source))

console.log("\nthe bar button keeps every path working")
const pressed = (source.match(/onPressed: function\(mouseButton\) \{[\s\S]*?\n {4}\}/) || [""])[0]
check("the handler is present", pressed !== "")
check("right click switches mode", /root\.switchTo\(/.test(pressed) && /Qt\.RightButton/.test(pressed))
check("right click also dismisses the card", /root\.close\(\)/.test(pressed))
check("middle click pauses or resumes", /root\.togglePause\(\)/.test(pressed))
check("left click toggles the card", /root\.popupOpen = !root\.popupOpen/.test(pressed))

console.log("\nthe week strip opens a day")
check("a bar in the strip is clickable",
  /onClicked: root\.toggleDay\(modelData\.day\)/.test(source))
check("a second click closes the day",
  /root\.selectedDay = root\.selectedDay === day \? "" : day/.test(source))
check("the detail line reads the shared summary",
  /Model\.daySummary\(timerState, selectedDay, nowMs\)/.test(source))
check("the detail line is hidden until a day is picked",
  /visible: root\.selected !== null/.test(source))
check("the detail line is translated", /strings\.t\("popup\.dayDetail"\)/.test(source))
check("the day is labelled in the local date format",
  /Qt\.formatDate\(new Date\(day \+ "T12:00:00"\), "ddd d MMM"\)/.test(source))

console.log("\nthe state and the clock stay in step")
const saveOnExit = (source.match(/function saveOnExit\(\) \{[\s\S]*?\n {2}\}/) || [""])[0]
check("teardown drops a sleep like the tick does", /Model\.foldLate\(/.test(saveOnExit), saveOnExit)
check("teardown never folds a whole sleep in", !/Model\.fold\(/.test(saveOnExit))
check("the block line uses the model's progress",
  /root\.pomodoroProgress/.test(source))
check("the goal notice waits for the model's say-so",
  /Model\.shouldCelebrateGoal\(root\.timerState/.test(source))
check("and records the day once sent", /Model\.markGoalNotified\(root\.timerState/.test(source))

console.log("\nthe keyboard route matches the plugin id")
const moduleName = (source.match(/moduleName:\s*"([^"]+)"/) || [])[1]
const ipcTarget = (source.match(/IpcHandler \{[\s\S]*?target:\s*"([^"]+)"/) || [])[1]
check("moduleName is set", moduleName === "toutankhamoun.worktimer", String(moduleName))
check("IpcHandler targets the same id", ipcTarget === moduleName, String(ipcTarget))
check("only the leading bar instance answers",
  /IpcHandler \{[\s\S]*?enabled:\s*root\.isLeader/.test(source))
check("IpcHandler can toggle the card",
  /function toggle\(\): void \{[\s\S]*?root\.popupOpen = !root\.popupOpen/.test(source))
for (const command of ["open", "close", "startWork", "startBreak", "togglePause", "stop", "reset"])
  check("IpcHandler exposes " + command, new RegExp("function " + command + "\\(\\): void").test(source))

console.log(failures === 0 ? "\nALL OK" : "\n" + failures + " FAILED")
process.exitCode = failures === 0 ? 0 : 1
