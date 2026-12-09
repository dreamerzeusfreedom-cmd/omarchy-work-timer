// Pure state and time math for the work & break timer.
// Qt-free on purpose: the bar widget owns files, clocks and strings, and
// tests/model.test.js runs every rule here under node.
//
// The running session is stored as a base plus an absolute anchor rather than
// as a count that ticks upward: elapsed = elapsedBase + (now - anchorMs).
// Every bar surface on every monitor therefore shows the same figure, and a
// folded snapshot never moves the displayed time.

var VERSION = 1
var HISTORY_LIMIT = 1200
var HISTORY_DAYS = 92
var MAX_SESSION_SECONDS = 7 * 24 * 60 * 60

var DEFAULT_SETTINGS = {
  pomodoro: false,
  workMinutes: 25,
  breakMinutes: 5,
  dailyGoalHours: 6,
  notify: true
}

function pad2(value) {
  var n = Math.floor(Math.abs(Number(value) || 0))
  return n < 10 ? "0" + n : String(n)
}

function isFiniteNumber(value) {
  return typeof value === "number" && isFinite(value)
}

function toNumber(value, fallback) {
  var n = Number(value)
  return isFinite(n) ? n : fallback
}

function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value))
}

function isDayKey(value) {
  return typeof value === "string" && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)
}

// Local calendar day, so "today" turns over at the clock the user reads.
function dayKey(ms) {
  var date = new Date(ms)
  return date.getFullYear() + "-" + pad2(date.getMonth() + 1) + "-" + pad2(date.getDate())
}

function startOfDay(ms) {
  var date = new Date(ms)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

function settingsFrom(raw) {
  var source = raw && typeof raw === "object" ? raw : {}
  var out = {}
  out.pomodoro = source.pomodoro === true || source.pomodoro === "true"
  out.notify = source.notify === undefined || source.notify === null
    ? DEFAULT_SETTINGS.notify
    : source.notify === true || source.notify === "true"
  out.workMinutes = Math.round(clamp(toNumber(source.workMinutes, DEFAULT_SETTINGS.workMinutes), 1, 600))
  out.breakMinutes = Math.round(clamp(toNumber(source.breakMinutes, DEFAULT_SETTINGS.breakMinutes), 1, 600))
  out.dailyGoalHours = clamp(toNumber(source.dailyGoalHours, DEFAULT_SETTINGS.dailyGoalHours), 0, 24)
  return out
}

function freshState(now) {
  return {
    version: VERSION,
    rev: 1,
    mode: "work",
    tracking: true,
    running: true,
    elapsedBase: 0,
    anchorMs: now,
    sessionStartMs: now,
    day: dayKey(now),
    history: [],
    savedAt: now
  }
}

function normalizeEntry(entry) {
  if (!entry || typeof entry !== "object") return null
  var seconds = Math.floor(toNumber(entry.seconds, 0))
  if (seconds < 1 || seconds > MAX_SESSION_SECONDS) return null
  if (!isDayKey(entry.day)) return null
  var start = Math.round(toNumber(entry.start, 0))
  var end = Math.round(toNumber(entry.end, start))
  if (start <= 0) start = end
  return {
    day: entry.day,
    mode: entry.mode === "break" ? "break" : "work",
    start: start,
    end: end,
    seconds: seconds
  }
}

function normalizeHistory(raw, now) {
  if (!Array.isArray(raw)) return []
  var cutoff = now - HISTORY_DAYS * 24 * 60 * 60 * 1000
  var out = []
  for (var i = 0; i < raw.length; i++) {
    var entry = normalizeEntry(raw[i])
    if (!entry) continue
    if (entry.end < cutoff) continue
    out.push(entry)
  }
  if (out.length > HISTORY_LIMIT) out = out.slice(out.length - HISTORY_LIMIT)
  return out
}

function copyState(state) {
  return {
    version: VERSION,
    rev: state.rev,
    mode: state.mode,
    tracking: state.tracking,
    running: state.running,
    elapsedBase: state.elapsedBase,
    anchorMs: state.anchorMs,
    sessionStartMs: state.sessionStartMs,
    day: state.day,
    history: state.history,
    savedAt: state.savedAt
  }
}

// A stored snapshot, made safe and brought up to today. An unreadable or
// missing snapshot starts a work session now rather than losing the widget.
function normalizeState(raw, now) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return freshState(now)

  var mode = raw.mode === "break" ? "break" : "work"
  var tracking = raw.tracking === undefined ? true : raw.tracking === true
  var running = tracking && raw.running === true
  var elapsedBase = clamp(toNumber(raw.elapsedBase, 0), 0, MAX_SESSION_SECONDS)
  var anchorMs = isFiniteNumber(raw.anchorMs) && raw.anchorMs > 0 ? raw.anchorMs : now
  if (anchorMs > now) anchorMs = now
  var sessionStartMs = isFiniteNumber(raw.sessionStartMs) && raw.sessionStartMs > 0
    ? raw.sessionStartMs : Math.max(0, anchorMs - Math.round(elapsedBase * 1000))
  // A snapshot without a write time is treated as written at its anchor.
  var savedAt = isFiniteNumber(raw.savedAt) && raw.savedAt > 0 ? raw.savedAt : anchorMs
  // A snapshot describes the moment it was written. Anything after that is
  // time the shell was off, so the anchor moves to now and the saved figure
  // is what the restored session keeps.
  if (running) {
    elapsedBase += Math.max(0, savedAt - anchorMs) / 1000
    anchorMs = now
  }
  var state = {
    version: VERSION,
    rev: Math.max(0, Math.round(toNumber(raw.rev, 0))),
    mode: mode,
    tracking: tracking,
    running: running,
    elapsedBase: elapsedBase,
    anchorMs: anchorMs,
    sessionStartMs: sessionStartMs,
    day: isDayKey(raw.day) ? raw.day : dayKey(now),
    history: normalizeHistory(raw.history, now),
    savedAt: savedAt
  }
  return rollover(state, now)
}

function elapsedSeconds(state, now) {
  var seconds = state.elapsedBase
  if (state.tracking && state.running && now > state.anchorMs)
    seconds += (now - state.anchorMs) / 1000
  return clamp(seconds, 0, MAX_SESSION_SECONDS)
}

function withHistory(state, entry, now) {
  var history = normalizeHistory(state.history.concat([entry]), now)
  var next = copyState(state)
  next.history = history
  return next
}

function appendCurrent(state, endMs, now) {
  var seconds = Math.floor(elapsedSeconds(state, endMs))
  if (!state.tracking || seconds < 1) return copyState(state)
  return withHistory(state, {
    day: state.day,
    mode: state.mode,
    start: Math.round(state.sessionStartMs),
    end: Math.round(endMs),
    seconds: seconds
  }, now)
}

// A midnight that passed while the shell was asleep splits the session there
// instead of crediting the night to yesterday or today.
function rollover(state, now) {
  var today = dayKey(now)
  if (state.day === today) return state
  var midnight = startOfDay(now)
  var next = appendCurrent(state, midnight, now)
  next = copyState(next)
  next.day = today
  next.elapsedBase = 0
  next.anchorMs = now
  next.sessionStartMs = now
  next.rev = state.rev + 1
  next.savedAt = now
  return next
}

// Snapshot for writing: the elapsed figure is unchanged, only the anchor
// moves, so a save never makes the timer jump.
function fold(state, now) {
  var next = copyState(state)
  next.elapsedBase = elapsedSeconds(state, now)
  next.anchorMs = now
  next.savedAt = now
  next.rev = state.rev + 1
  return next
}

function startSession(state, mode, now) {
  var next = appendCurrent(state, now, now)
  next = copyState(next)
  next.mode = mode === "break" ? "break" : "work"
  next.tracking = true
  next.running = true
  next.elapsedBase = 0
  next.anchorMs = now
  next.sessionStartMs = now
  next.day = dayKey(now)
  next.rev = state.rev + 1
  next.savedAt = now
  return next
}

function startTracking(state, mode, now) {
  if (state.tracking && state.mode === mode) {
    var same = state.running ? state : resume(state, now)
    return same
  }
  return startSession(state, mode, now)
}

function switchMode(state, mode, now) {
  if (state.tracking && state.mode === mode) return state
  return startSession(state, mode, now)
}

function toggleMode(state, now) {
  return startSession(state, state.mode === "work" ? "break" : "work", now)
}

function pause(state, now) {
  if (!state.tracking || !state.running) return state
  var next = fold(state, now)
  next.running = false
  return next
}

function resume(state, now) {
  if (!state.tracking) return startSession(state, state.mode, now)
  if (state.running) return state
  var next = copyState(state)
  next.elapsedBase = elapsedSeconds(state, now)
  next.anchorMs = now
  next.running = true
  next.rev = state.rev + 1
  next.savedAt = now
  return next
}

// Throws the current session away, unlike every other transition.
function resetCurrent(state, now) {
  var next = copyState(state)
  next.elapsedBase = 0
  next.anchorMs = now
  next.sessionStartMs = now
  next.rev = state.rev + 1
  next.savedAt = now
  return next
}

function stopTracking(state, now) {
  if (!state.tracking && !state.running) return state
  var next = appendCurrent(state, now, now)
  next = copyState(next)
  next.tracking = false
  next.running = false
  next.elapsedBase = 0
  next.anchorMs = now
  next.sessionStartMs = now
  next.rev = state.rev + 1
  next.savedAt = now
  return next
}

function isToday(state, now) {
  return state.day === dayKey(now)
}

function todayStats(state, now) {
  var today = dayKey(now)
  var work = 0
  var rest = 0
  var sessions = 0
  for (var i = 0; i < state.history.length; i++) {
    var entry = state.history[i]
    if (entry.day !== today) continue
    if (entry.mode === "break") rest += entry.seconds
    else {
      work += entry.seconds
      sessions += 1
    }
  }
  if (state.tracking && state.day === today) {
    var live = Math.floor(elapsedSeconds(state, now))
    if (state.mode === "break") rest += live
    else {
      work += live
      if (live > 0) sessions += 1
    }
  }
  return { work: work, break: rest, sessions: sessions }
}

function weekStats(state, now) {
  var days = {}
  var work = 0
  var rest = 0
  for (var d = 0; d < 7; d++) days[dayKey(now - d * 24 * 60 * 60 * 1000)] = true
  for (var i = 0; i < state.history.length; i++) {
    var entry = state.history[i]
    if (!days[entry.day]) continue
    if (entry.mode === "break") rest += entry.seconds
    else work += entry.seconds
  }
  if (state.tracking && isToday(state, now)) {
    var live = Math.floor(elapsedSeconds(state, now))
    if (state.mode === "break") rest += live
    else work += live
  }
  return { work: work, break: rest }
}

function pomodoroTargetSeconds(mode, settings) {
  var minutes = mode === "break" ? settings.breakMinutes : settings.workMinutes
  return Math.round(clamp(minutes, 1, 600) * 60)
}

function pomodoroRemaining(state, settings, now) {
  return Math.max(0, pomodoroTargetSeconds(state.mode, settings) - elapsedSeconds(state, now))
}

function pomodoroDue(state, settings, now) {
  if (!settings.pomodoro || !state.tracking || !state.running) return false
  return elapsedSeconds(state, now) >= pomodoroTargetSeconds(state.mode, settings)
}

function goalSeconds(settings) {
  return Math.round(clamp(settings.dailyGoalHours, 0, 24) * 3600)
}

function goalProgress(workedSeconds, settings) {
  var goal = goalSeconds(settings)
  if (goal <= 0) return 0
  return clamp(workedSeconds / goal, 0, 1)
}

function splitClock(seconds) {
  var total = Math.floor(clamp(seconds, 0, MAX_SESSION_SECONDS))
  return {
    h: Math.floor(total / 3600),
    m: Math.floor(total / 60) % 60,
    s: total % 60
  }
}

function splitDuration(seconds) {
  var total = Math.floor(clamp(seconds, 0, MAX_SESSION_SECONDS))
  return {
    h: Math.floor(total / 3600),
    m: Math.floor(total / 60) % 60
  }
}

function formatClock(seconds) {
  var parts = splitClock(seconds)
  return pad2(parts.h) + ":" + pad2(parts.m) + ":" + pad2(parts.s)
}

function formatShort(seconds) {
  var parts = splitDuration(seconds)
  if (parts.h > 0) return parts.h + "h " + pad2(parts.m) + "m"
  return parts.m + "m"
}
