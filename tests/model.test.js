// The timer's rules, checked without a desktop: run with
//   node tests/model.test.js
const fs = require("fs")
const path = require("path")
const vm = require("vm")

const source = fs.readFileSync(path.join(__dirname, "..", "Model.js"), "utf8")
const context = vm.createContext({ Date, JSON, Math, Number, String, isFinite, Array })
const Model = vm.runInContext(source + `
;({
  freshState, normalizeState, elapsedSeconds, rollover, fold, startSession,
  startTracking, switchMode, toggleMode, pause, resume, resetCurrent,
  stopTracking, todayStats, weekStats, settingsFrom, pomodoroTargetSeconds,
  pomodoroRemaining, pomodoroDue, goalSeconds, goalProgress, splitClock,
  splitDuration, formatClock, formatShort, dayKey, startOfDay,
  isSuspendGap, skipGap, foldLate, completeBlock, isLongBreak, dayStats, lastSevenDays,
  goalStreak, daySummary, pomodoroProgress, goalReached, shouldCelebrateGoal,
  markGoalNotified, SUSPEND_GAP_MS
})`, context)

let failures = 0
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) {
    failures++
    console.log("  FAIL " + name + ": got " + JSON.stringify(got) + ", wanted " + JSON.stringify(want))
  } else {
    console.log("  ok   " + name)
  }
}
function section(name) { console.log("\n" + name) }

const at = (day, hour, minute = 0, second = 0) => new Date(2026, 11, day, hour, minute, second, 0).getTime()

section("clock and duration formatting")
check("pads hours, minutes and seconds", Model.formatClock(5025), "01:23:45")
check("keeps long hours whole", Model.formatClock(36000), "10:00:00")
check("short duration with hours", Model.formatShort(11520), "3h 12m")
check("short duration in minutes", Model.formatShort(480), "8m")
check("negative clamps to zero", Model.formatClock(-5), "00:00:00")

section("a fresh state starts a work session")
let now = at(9, 9)
let state = Model.freshState(now)
check("mode", state.mode, "work")
check("tracking", state.tracking, true)
check("running", state.running, true)
check("elapsed at start", Model.elapsedSeconds(state, now), 0)
check("elapsed after a minute", Model.elapsedSeconds(state, now + 60000), 60)

section("pause freezes the figure, resume continues it")
let paused = Model.pause(state, now + 60000)
check("paused running flag", paused.running, false)
check("figure holds", Model.elapsedSeconds(paused, now + 600000), 60)
let resumed = Model.resume(paused, now + 600000)
check("resumed running flag", resumed.running, true)
check("figure continues from the pause", Model.elapsedSeconds(resumed, now + 660000), 120)
check("pause alone keeps the session open", resumed.sessionStartMs, state.sessionStartMs)

section("switching modes saves the session that ended")
let working = Model.resume(paused, now + 60000)
let onBreak = Model.switchMode(working, "break", now + 120000)
check("new mode", onBreak.mode, "break")
check("break starts at zero", onBreak.elapsedBase, 0)
check("history gained one work session", onBreak.history.length, 1)
check("saved work seconds", onBreak.history[0].seconds, 120)
check("saved under today", onBreak.history[0].day, Model.dayKey(now))
let totals = Model.todayStats(onBreak, now + 180000)
check("work total today", totals.work, 120)
check("break total includes the live break", totals.break, 60)
check("one work session today", totals.sessions, 1)

section("switching to the mode already tracked is a no-op")
let same = Model.switchMode(state, "work", now + 5000)
check("same object", same === state, true)

section("reset discards the current session only")
let reset = Model.resetCurrent(working, now + 90000)
check("figure cleared", Model.elapsedSeconds(reset, now + 90000), 0)
check("mode kept", reset.mode, "work")
check("no history entry", reset.history.length, 0)
check("still tracking", reset.tracking, true)

section("stop tracking saves and parks the timer")
let stopped = Model.stopTracking(working, now + 90000)
check("not tracking", stopped.tracking, false)
check("not running", stopped.running, false)
check("figure cleared", Model.elapsedSeconds(stopped, now + 900000), 0)
check("work saved", stopped.history[0].seconds, 90)
check("start work again", Model.startTracking(stopped, "work", now + 900000).running, true)

section("a midnight that passes while tracking splits the session")
const lateYesterday = at(8, 23)
const todayAtHalfPastMidnight = at(9, 0, 30)
let overnight = Model.freshState(lateYesterday)
let afterMidnight = Model.rollover(overnight, todayAtHalfPastMidnight)
check("history kept yesterday's hour", afterMidnight.history[0].seconds, 3600)
check("history day", afterMidnight.history[0].day, Model.dayKey(lateYesterday))
check("today starts at zero", afterMidnight.elapsedBase, 0)
check("today's date", afterMidnight.day, Model.dayKey(todayAtHalfPastMidnight))
check("work today", Model.todayStats(afterMidnight, todayAtHalfPastMidnight).work, 0)

section("restoring a snapshot never counts the time the shell was off")
let saved = Model.fold(state, now + 60000)
check("fold keeps the displayed figure", Model.elapsedSeconds(saved, now + 60000), 60)
let restoredSnapshot = Model.normalizeState(saved, now + 3600000)
check("restoring does not count downtime", Model.elapsedSeconds(restoredSnapshot, now + 3600000), 60)
check("restored session keeps counting from now", Model.elapsedSeconds(restoredSnapshot, now + 3660000), 120)
check("fold bumps the revision", saved.rev, state.rev + 1)

section("rollover on load splits at midnight")
let raw = {
  mode: "work", tracking: true, running: true, elapsedBase: 3600,
  anchorMs: lateYesterday, sessionStartMs: lateYesterday,
  savedAt: lateYesterday,
  day: Model.dayKey(lateYesterday), history: [], rev: 4
}
let restored = Model.normalizeState(raw, todayAtHalfPastMidnight)
check("yesterday credited up to midnight", restored.history[0].seconds, 3600)
check("starts today empty", restored.elapsedBase, 0)
check("revision moved", restored.rev, 5)

section("bad snapshots degrade to a safe state")
check("null starts fresh", Model.normalizeState(null, now).running, true)
check("string starts fresh", Model.normalizeState("nope", now).mode, "work")
check("garbage fields are replaced", Model.normalizeState({ mode: "sleep", running: "yes", elapsedBase: -4, history: "x" }, now).mode, "work")
check("a running flag without tracking is ignored",
  Model.normalizeState({ tracking: false, running: true }, now).running, false)
check("history entries without seconds are dropped",
  Model.normalizeState({ history: [{ day: Model.dayKey(now), mode: "work", seconds: 0 }] }, now).history.length, 0)
check("history entries without a day are dropped",
  Model.normalizeState({ history: [{ mode: "work", seconds: 60 }] }, now).history.length, 0)
check("old history is trimmed",
  Model.normalizeState({ history: [{ day: "2020-01-01", mode: "work", seconds: 60, start: 0, end: 0 }] }, now).history.length, 0)

section("today and week totals")
let historyState = Model.normalizeState({
  day: Model.dayKey(now), tracking: true, running: true, elapsedBase: 0,
  anchorMs: now, sessionStartMs: now,
  history: [
    { day: Model.dayKey(now), mode: "work", start: now - 7200000, end: now, seconds: 3600 },
    { day: Model.dayKey(now), mode: "break", start: now - 600000, end: now, seconds: 300 },
    { day: Model.dayKey(now - 86400000), mode: "work", start: now - 90000000, end: now - 86400000, seconds: 7200 },
    { day: Model.dayKey(now - 8 * 86400000), mode: "work", start: now - 900000000, end: now, seconds: 9999 }
  ]
}, now)
check("today work", Model.todayStats(historyState, now).work, 3600)
check("today break", Model.todayStats(historyState, now).break, 300)
check("today sessions", Model.todayStats(historyState, now).sessions, 1)
check("week work", Model.weekStats(historyState, now).work, 10800)
check("week break", Model.weekStats(historyState, now).break, 300)

section("pomodoro")
const settings = Model.settingsFrom({ pomodoro: true, workMinutes: 25, breakMinutes: 5 })
check("work target", Model.pomodoroTargetSeconds("work", settings), 1500)
check("break target", Model.pomodoroTargetSeconds("break", settings), 300)
check("not due before the target", Model.pomodoroDue(state, settings, now + 1499000), false)
check("due at the target", Model.pomodoroDue(state, settings, now + 1500000), true)
check("never due while paused", Model.pomodoroDue(Model.pause(state, now), settings, now + 1500000), false)
check("never due when off", Model.pomodoroDue(state, Model.settingsFrom({}), now + 1500000), false)
check("remaining counts down", Model.pomodoroRemaining(state, settings, now + 600000), 900)
check("toggle goes to break", Model.toggleMode(state, now).mode, "break")

section("settings and goal")
check("defaults", Model.settingsFrom(undefined), {
  pomodoro: false,
  notify: true,
  workMinutes: 25,
  breakMinutes: 5,
  longBreakAfter: 4,
  longBreakMinutes: 15,
  dailyGoalHours: 6
})
check("long breaks can be turned off", Model.settingsFrom({ longBreakAfter: 0 }).longBreakAfter, 0)
check("a long break keeps a sane length", Model.settingsFrom({ longBreakMinutes: 0 }).longBreakMinutes, 1)
check("strings from shell.json coerce", Model.settingsFrom({ workMinutes: "30", notify: false, dailyGoalHours: "7.5" }).workMinutes, 30)
check("out-of-range minutes clamp", Model.settingsFrom({ workMinutes: 0 }).workMinutes, 1)
check("goal seconds", Model.goalSeconds(Model.settingsFrom({ dailyGoalHours: 6 })), 21600)
check("progress clamps at the goal", Model.goalProgress(30000, Model.settingsFrom({ dailyGoalHours: 6 })), 1)
check("progress at half", Model.goalProgress(10800, Model.settingsFrom({ dailyGoalHours: 6 })), 0.5)
check("no goal means no progress", Model.goalProgress(10800, Model.settingsFrom({ dailyGoalHours: 0 })), 0)

section("a suspend gap is not work")
now = at(9, 9)
state = Model.freshState(now)
check("a normal tick is not a gap", Model.isSuspendGap(now, now + 1000), false)
check("a long silence is a gap", Model.isSuspendGap(now, now + Model.SUSPEND_GAP_MS + 1000), true)
check("no previous tick is not a gap", Model.isSuspendGap(0, now), false)
let slept = Model.skipGap(state, now + 5000, now + 3 * 3600 * 1000)
check("the figure stops at the last tick", Model.elapsedSeconds(slept, slept.anchorMs), 5)
check("and runs on from there", Model.elapsedSeconds(slept, slept.anchorMs + 60000), 65)
check("a paused session is only re-anchored", Model.elapsedSeconds(
  Model.skipGap(Model.pause(state, now + 5000), now + 5000, now + 3 * 3600 * 1000),
  now + 3 * 3600 * 1000), 5)

section("an autosave that lands after a sleep drops the gap too")
let saveState = Model.startTracking(Model.freshState(now), "work", now)
check("a normal autosave folds the time", Model.elapsedSeconds(
  Model.foldLate(saveState, now + 10000, now + 10000), now + 10000), 10)
let lateSave = Model.foldLate(saveState, now + 10000, now + 3 * 3600 * 1000)
check("a late autosave stops at the last tick", Model.elapsedSeconds(lateSave, lateSave.anchorMs), 10)
check("and the session runs on from there", Model.elapsedSeconds(lateSave, lateSave.anchorMs + 2000), 12)

section("every fourth work block earns a long break")
let cycleSettings = Model.settingsFrom({ pomodoro: true, workMinutes: 25, breakMinutes: 5, longBreakAfter: 4, longBreakMinutes: 15 })
check("short break before the cycle is full", Model.pomodoroTargetSeconds("break", cycleSettings, 3), 300)
check("long break on the fourth", Model.pomodoroTargetSeconds("break", cycleSettings, 4), 900)
check("work blocks are never long", Model.pomodoroTargetSeconds("work", cycleSettings, 4), 1500)
check("a break with no cycle is short", Model.pomodoroTargetSeconds("break", cycleSettings), 300)
check("0 disables long breaks", Model.pomodoroTargetSeconds("break", Model.settingsFrom({ longBreakAfter: 0 }), 4), 300)
let cycleState = Model.freshState(now)
cycleState.cycle = 3
let afterWork = Model.completeBlock(cycleState, cycleSettings, now + 1500000)
check("the finished block is counted", afterWork.cycle, 4)
check("its time is saved", afterWork.history.length, 1)
check("and it starts a break", afterWork.mode, "break")
check("which is the long one", Model.pomodoroTargetSeconds("break", cycleSettings, afterWork.cycle), 900)
let afterLong = Model.completeBlock(afterWork, cycleSettings, now + 2400000)
check("the long break closes the cycle", afterLong.cycle, 0)
check("and work starts again", afterLong.mode, "work")
let afterShort = Model.completeBlock(Model.switchMode(cycleState, "break", now), cycleSettings, now + 600000)
check("a short break keeps the cycle", afterShort.cycle, 3)

section("the last seven days and the streak")
now = at(9, 9)
const dayBack = (offset) => Model.dayKey(new Date(2026, 11, 9 - offset, 12))
state = Model.freshState(now)
state.elapsedBase = 600
state.anchorMs = now
state.history = [
  { day: dayBack(0), mode: "work", start: 1, end: 2, seconds: 3600 },
  { day: dayBack(0), mode: "break", start: 1, end: 2, seconds: 600 },
  { day: dayBack(1), mode: "work", start: 1, end: 2, seconds: 6 * 3600 },
  { day: dayBack(3), mode: "work", start: 1, end: 2, seconds: 2 * 3600 }
]
let goalSettings = Model.settingsFrom({ dailyGoalHours: 1 })
check("a day counts its open session", Model.dayStats(state, dayBack(0), now), { work: 4200, break: 600 })
let days = Model.lastSevenDays(state, goalSettings, now)
check("seven days", days.length, 7)
check("oldest first", days[0].day, dayBack(6))
check("today last", days[6].day, dayBack(0))
check("today's work", days[6].work, 4200)
check("a day that met the goal", days[6].goalMet, true)
check("a day with nothing on it", days[2].goalMet, false)
check("a quiet day is still there", days[0].work, 0)
check("streak counts back from today", Model.goalStreak(state, goalSettings, now), 2)
check("no goal, no streak", Model.goalStreak(state, Model.settingsFrom({ dailyGoalHours: 0 }), now), 0)
let openDay = Model.freshState(now)
openDay.history = [{ day: dayBack(1), mode: "work", start: 1, end: 2, seconds: 6 * 3600 }]
check("an unfinished today does not break the run", Model.goalStreak(openDay, goalSettings, now), 1)
openDay.history.push({ day: dayBack(2), mode: "work", start: 1, end: 2, seconds: 60 })
check("a missed day ends it", Model.goalStreak(openDay, goalSettings, now), 1)

section("one day at a time for the week strip")
now = at(9, 9)
state = Model.freshState(now)
state.elapsedBase = 600
state.anchorMs = now
state.history = [
  { day: dayBack(0), mode: "work", start: 1, end: 2, seconds: 3600 },
  { day: dayBack(0), mode: "break", start: 1, end: 2, seconds: 600 },
  { day: dayBack(1), mode: "work", start: 1, end: 2, seconds: 7200 },
  { day: dayBack(1), mode: "work", start: 1, end: 2, seconds: 1800 }
]
let summary = Model.daySummary(state, dayBack(0), now)
check("today's work, open session included", summary.work, 4200)
check("today's break", summary.break, 600)
check("today's sessions count the open one", summary.sessions, 2)
check("a past day counts its saved sessions", Model.daySummary(state, dayBack(1), now).sessions, 2)
check("a quiet day is all zeroes", Model.daySummary(state, dayBack(2), now), { work: 0, break: 0, sessions: 0 })

section("the block progress line")
let blockSettings = Model.settingsFrom({ pomodoro: true, workMinutes: 10 })
check("nothing at the start", Model.pomodoroProgress(Model.freshState(now), blockSettings, now), 0)
check("halfway", Model.pomodoroProgress(Model.freshState(now), blockSettings, now + 300000), 0.5)
check("clamped at the target", Model.pomodoroProgress(Model.freshState(now), blockSettings, now + 3600000), 1)
check("counting up has no target", Model.pomodoroProgress(state, Model.settingsFrom({}), now + 300000), 0)

section("the daily goal is announced once a day")
let goalDay = Model.settingsFrom({ dailyGoalHours: 1 })
state = Model.freshState(now)
state.history = [{ day: dayBack(0), mode: "work", start: 1, end: 2, seconds: 3600 }]
check("the goal counts saved sessions", Model.goalReached(state, goalDay, now), true)
check("it fires the first time", Model.shouldCelebrateGoal(state, goalDay, now), true)
check("no goal never fires", Model.shouldCelebrateGoal(state, Model.settingsFrom({ dailyGoalHours: 0 }), now), false)
check("an unfinished day does not fire",
  Model.shouldCelebrateGoal(Model.freshState(now), goalDay, now), false)
let marked = Model.markGoalNotified(state, now)
check("the day is recorded", marked.goalDay, Model.dayKey(now))
check("the revision moves", marked.rev, state.rev + 1)
check("the figure is untouched", Model.elapsedSeconds(marked, now), 0)
check("a second tick stays quiet", Model.shouldCelebrateGoal(marked, goalDay, now + 60000), false)
check("the marker survives a reload",
  Model.normalizeState(JSON.parse(JSON.stringify(marked)), now).goalDay, Model.dayKey(now))
check("a garbage marker is dropped", Model.normalizeState({ goalDay: 7 }, now).goalDay, "")
check("an old snapshot has no marker", Model.normalizeState({ mode: "work" }, now).goalDay, "")

console.log(failures === 0 ? "\nALL OK" : "\n" + failures + " FAILED")
process.exitCode = failures === 0 ? 0 : 1
