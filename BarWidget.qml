import QtQuick
import Quickshell
import Quickshell.Io
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "Model.js" as Model

// Work & break timer for the Omarchy bar.
//
// One state file under ~/.local/state/omarchy/worktimer/ is the truth for
// every bar surface: the running session is stored as a base plus an absolute
// anchor, so each monitor reads the same elapsed time and a save never makes
// the clock jump. The shell process owns the ticking; there is no daemon.
BarWidget {
  id: root
  moduleName: "toutankhamoun.worktimer"

  // Not `state`: Item already has a `state` property of its own.
  property var timerState: Model.freshState(Date.now())
  property bool loaded: false
  property bool popupOpen: false
  property double nowMs: Date.now()
  // The previous tick, so a long silence can be told apart from normal time.
  property double lastTickMs: 0

  readonly property var config: Model.settingsFrom(root.settings)
  readonly property real elapsed: Model.elapsedSeconds(timerState, nowMs)
  readonly property var today: Model.todayStats(timerState, nowMs)
  readonly property var week: Model.weekStats(timerState, nowMs)
  readonly property var days: Model.lastSevenDays(timerState, config, nowMs)
  readonly property int streak: Model.goalStreak(timerState, config, nowMs)
  readonly property real goalProgress: Model.goalProgress(today.work, config)
  readonly property real pomodoroLeft: Model.pomodoroRemaining(timerState, config, nowMs)
  readonly property real pomodoroProgress: Model.pomodoroProgress(timerState, config, nowMs)
  readonly property bool pomodoroOn: config.pomodoro === true
  // A bar in the week strip was clicked: that day's numbers are shown under it.
  property string selectedDay: ""
  readonly property var selected: selectedDay === ""
    ? null : Model.daySummary(timerState, selectedDay, nowMs)
  readonly property bool tracking: timerState.tracking === true
  readonly property bool running: timerState.tracking === true && timerState.running === true
  readonly property string mode: timerState.mode === "break" ? "break" : "work"
  readonly property string modeIcon: mode === "break" ? "󰒲" : "󰔛"

  // Only the first live surface writes the periodic fold and sends
  // notifications; every surface adopts newer revisions from the file.
  readonly property bool isLeader: {
    var peers = root.bar && typeof root.bar.moduleWidgets === "function"
      ? root.bar.moduleWidgets(root.moduleName) : []
    return peers.length === 0 || peers[0] === root
  }

  readonly property string stateDir: (Quickshell.env("XDG_STATE_HOME") || (Quickshell.env("HOME") + "/.local/state")) + "/omarchy/worktimer"
  readonly property string statePath: stateDir + "/state.json"

  Translations {
    id: strings
    directory: Qt.resolvedUrl("i18n")
  }

  // -------------------------------------------------------------- formatting

  function two(value) {
    return value < 10 ? Commons.I18n.zeroDigit + Commons.I18n.formatNumber(value) : Commons.I18n.formatNumber(value)
  }

  function clockText(seconds) {
    var parts = Model.splitClock(seconds)
    return two(parts.h) + ":" + two(parts.m) + ":" + two(parts.s)
  }

  // The strip's day label, in the desktop's own date format and language.
  function dayLabel(day) {
    return Qt.formatDate(new Date(day + "T12:00:00"), "ddd d MMM")
  }

  function toggleDay(day) {
    root.selectedDay = root.selectedDay === day ? "" : day
  }

  function durationText(seconds) {
    var parts = Model.splitDuration(seconds)
    var text = ""
    if (parts.h > 0) text = Commons.I18n.formatNumber(parts.h) + strings.t("unit.hour")
    if (parts.m > 0 || parts.h === 0)
      text += (text !== "" ? " " : "") + Commons.I18n.formatNumber(parts.m) + strings.t("unit.minute")
    return text
  }

  readonly property string modeLabel: mode === "break" ? strings.t("mode.break") : strings.t("mode.work")
  readonly property string stateLabel: !tracking
    ? strings.t("state.stopped")
    : (!running ? strings.t("state.paused")
      : (pomodoroOn ? strings.t("popup.left").arg(durationText(pomodoroLeft)) : ""))
  readonly property string tooltip: strings.t("tooltip.bar").arg(modeLabel).arg(clockText(elapsed)).arg(durationText(today.work))
  readonly property string barText: vertical ? modeIcon : modeIcon + " " + clockText(elapsed)

  // ------------------------------------------------------------ persistence

  function parseStored(raw) {
    try {
      return JSON.parse(raw || "{}")
    } catch (error) {
      return null
    }
  }

  function applyStored(raw) {
    if (!root.ready) return
    var incoming = Model.normalizeState(root.parseStored(raw), Date.now())
    if (root.loaded) {
      // A write of ours echoes back unchanged; an older revision is a surface
      // that has not caught up yet and must not drag this one backwards.
      if (incoming.rev < root.timerState.rev) return
      if (JSON.stringify(incoming) === JSON.stringify(root.timerState)) return
    }
    root.timerState = incoming
    root.loaded = true
    root.nowMs = Date.now()
  }

  function writeState() {
    if (!root.loaded) return
    stateFile.setText(JSON.stringify(root.timerState) + "\n")
  }

  function apply(next) {
    root.timerState = next
    root.nowMs = Date.now()
    root.writeState()
  }

  function autosave() {
    // This timer can be the first thing to run after a sleep, so it drops the
    // gap exactly like tick() does.
    var now = Date.now()
    root.timerState = Model.foldLate(root.timerState, root.lastTickMs, now)
    root.lastTickMs = now
    root.nowMs = now
    root.writeState()
  }

  // Teardown can be the first thing to run after a resume too (a restart
  // while the machine was asleep), so it drops the gap like tick() does.
  function saveOnExit() {
    if (!root.loaded) return
    root.timerState = Model.foldLate(root.timerState, root.lastTickMs, Date.now())
    root.writeState()
  }

  // ---------------------------------------------------------------- actions

  // PopupCard hands outside-click dismissal back to its owner through this
  // method. Without it the card clears its own `open` binding, so the next
  // toggle flips popupOpen but the card never reopens and the timer looks
  // gone for good.
  function close() {
    root.popupOpen = false
  }

  function startWork() {
    root.apply(Model.startTracking(root.timerState, "work", Date.now()))
  }

  function startBreak() {
    root.apply(Model.startTracking(root.timerState, "break", Date.now()))
  }

  function switchTo(nextMode) {
    root.apply(Model.switchMode(root.timerState, nextMode, Date.now()))
  }

  function togglePause() {
    var now = Date.now()
    root.apply(root.timerState.running
      ? Model.pause(root.timerState, now)
      : Model.resume(root.timerState, now))
  }

  function resetSession() {
    root.apply(Model.resetCurrent(root.timerState, Date.now()))
  }

  function stopTracking() {
    root.apply(Model.stopTracking(root.timerState, Date.now()))
  }

  function tick() {
    var now = Date.now()
    var last = root.lastTickMs
    root.nowMs = now
    root.lastTickMs = now
    if (!root.isLeader) return

    // A tick minutes late is the machine coming back from suspend, not time
    // worked: keep the figure at the last tick seen and drop the gap.
    if (Model.isSuspendGap(last, now)) {
      root.apply(Model.skipGap(root.timerState, last, now))
      return
    }

    var rolled = Model.rollover(root.timerState, root.nowMs)
    if (rolled !== root.timerState) {
      root.apply(rolled)
      root.nowMs = Date.now()
    }
    if (Model.pomodoroDue(root.timerState, root.config, root.nowMs)) root.finishPomodoro()
    if (Model.shouldCelebrateGoal(root.timerState, root.config, root.nowMs)) root.celebrateGoal()
  }

  // Said once a day: the tick that first finds the goal met marks the day in
  // the state file, so a second monitor and a restart both stay quiet.
  function celebrateGoal() {
    var now = Date.now()
    root.apply(Model.markGoalNotified(root.timerState, now))
    if (!root.config.notify || !root.bar) return
    root.bar.run("omarchy-notification-send -g 󰔛 "
      + Util.shellQuote(strings.t("notify.goalTitle")) + " "
      + Util.shellQuote(strings.t("notify.goalBody").arg(root.durationText(root.today.work))))
  }

  // The block that ended is saved like any other session; the next one starts
  // in the opposite mode, and the pair is announced once, by the leader.
  function finishPomodoro() {
    var finished = root.mode
    var target = Model.pomodoroTargetSeconds(finished, root.config, root.timerState.cycle)
    var next = Model.completeBlock(root.timerState, root.config, Date.now())
    root.apply(next)
    if (!root.config.notify || !root.bar) return

    var title = finished === "work" ? strings.t("notify.breakTitle") : strings.t("notify.workTitle")
    var breakLength = root.durationText(Model.pomodoroTargetSeconds("break", root.config, next.cycle))
    var body = finished === "break"
      ? strings.t("notify.workBody").arg(root.durationText(target))
      : (Model.isLongBreak(next.cycle, root.config)
        ? strings.t("notify.longBreakBody").arg(root.durationText(target)).arg(breakLength)
        : strings.t("notify.breakBody").arg(root.durationText(target)).arg(breakLength))
    var glyph = finished === "work" ? "󰒲" : "󰔛"
    root.bar.run("omarchy-notification-send -g " + glyph + " "
      + Util.shellQuote(title) + " " + Util.shellQuote(body))
  }

  // ------------------------------------------------------------ persistence

  property bool ready: false

  Process {
    id: initProc
    running: true
    command: ["bash", "-c",
      "umask 077\n" +
      "mkdir -p -- \"$1\" || exit 1\n" +
      "[[ -e $2 ]] || printf '{}\\n' > \"$2\"\n",
      "worktimer-init", root.stateDir, root.statePath]
    onExited: root.ready = true
  }

  FileView {
    id: stateFile
    path: root.ready ? root.statePath : ""
    atomicWrites: true
    watchChanges: true
    printErrors: false
    onLoaded: root.applyStored(text())
    onLoadFailed: root.applyStored("")
    onFileChanged: reload()
  }

  // Repaints the label; the displayed figure is computed from the anchor, so
  // this timer never accumulates drift.
  Timer {
    interval: 1000
    repeat: true
    running: root.loaded && root.tracking && root.running
    onTriggered: root.tick()
  }

  // Ten seconds of exposure at most if the shell or the session dies.
  Timer {
    interval: 10000
    repeat: true
    running: root.loaded && root.tracking && root.running && root.isLeader
    onTriggered: root.autosave()
  }

  Component.onDestruction: root.saveOnExit()

  // Keyboard entry point: `omarchy-shell toutankhamoun.worktimer toggle`.
  // IpcHandler registers straight with Quickshell (the ShellIpc wrapper's
  // registry does not see third-party bar widgets in this shell). Every bar
  // surface mounts a copy, so only the first answers and the target stays
  // unique across monitors.
  IpcHandler {
    target: "toutankhamoun.worktimer"
    enabled: root.isLeader

    function toggle(): void {
      root.popupOpen = !root.popupOpen
    }

    function open(): void {
      root.popupOpen = true
    }

    function close(): void {
      root.popupOpen = false
    }

    function startWork(): void {
      root.startWork()
    }

    function startBreak(): void {
      root.startBreak()
    }

    function togglePause(): void {
      root.togglePause()
    }

    function stop(): void {
      root.stopTracking()
    }

    function reset(): void {
      root.resetSession()
    }
  }

  // ------------------------------------------------------------------- bar

  implicitWidth: button.implicitWidth
  implicitHeight: button.implicitHeight

  WidgetButton {
    id: button
    anchors.fill: parent
    bar: root.bar
    text: root.barText
    tooltipText: root.tooltip
    dimmed: !root.tracking || !root.running
    onPressed: function(mouseButton) {
      if (mouseButton === Qt.RightButton) {
        root.switchTo(root.mode === "work" ? "break" : "work")
        root.close()
      } else if (mouseButton === Qt.MiddleButton) {
        root.togglePause()
      } else {
        root.popupOpen = !root.popupOpen
      }
    }
  }

  // ------------------------------------------------------------------ card

  PopupCard {
    id: card
    anchorItem: root
    bar: root.bar
    owner: root
    open: root.popupOpen
    padding: Style.space(12)
    contentWidth: card.fittedContentWidth(Style.space(272))
    contentHeight: card.fittedContentHeight(column.implicitHeight)

    Column {
      id: column
      width: parent.width
      spacing: Style.space(10)

      // Mode, and where a pomodoro block stands.
      Item {
        width: parent.width
        height: Math.max(modeRow.implicitHeight, pomodoroText.implicitHeight)

        Row {
          id: modeRow
          anchors.left: parent.left
          anchors.verticalCenter: parent.verticalCenter
          spacing: Style.space(6)

          Rectangle {
            width: Style.space(6)
            height: width
            radius: width / 2
            anchors.verticalCenter: parent.verticalCenter
            color: root.mode === "work" ? Commons.Color.accent : Commons.Color.muted
          }

          Text {
            anchors.verticalCenter: parent.verticalCenter
            textFormat: Text.PlainText
            text: root.modeLabel
            color: Commons.Color.popups.text
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
            font.bold: true
            font.letterSpacing: 1
          }
        }

        Text {
          id: pomodoroText
          visible: root.pomodoroOn
          anchors.right: parent.right
          anchors.verticalCenter: parent.verticalCenter
          textFormat: Text.PlainText
          text: root.pomodoroOn ? root.durationText(root.pomodoroLeft) : ""
          color: Util.alpha(Commons.Color.popups.text, 0.55)
          font.family: Style.font.family
          font.pixelSize: Style.font.caption
        }
      }

      // The live figure: centred and bold, the card's one loud element. The
      // size is a multiple of the theme's display size, so it follows the
      // user's font setting. Tabular figures keep the centred clock from
      // wobbling as the digits change; fonts without them ignore the hint.
      Text {
        width: parent.width
        textFormat: Text.PlainText
        text: root.clockText(root.elapsed)
        horizontalAlignment: Text.AlignHCenter
        color: Commons.Color.popups.text
        font.family: Style.font.family
        font.pixelSize: Math.round(Style.font.displayLarge * 1.5)
        font.bold: true
        font.features: ({ "tnum": 1 })
        opacity: root.running ? 1 : 0.55

        Behavior on opacity {
          NumberAnimation { duration: Style.duration(160); easing.type: Easing.OutCubic }
        }
      }

      // How much of the current pomodoro block is gone. Counting-up mode has
      // no target, so the line is not drawn at all.
      Rectangle {
        width: parent.width
        height: Math.max(2, Style.space(2))
        radius: height / 2
        visible: root.pomodoroOn
        color: Util.alpha(Commons.Color.popups.text, 0.12)

        Rectangle {
          width: parent.width * root.pomodoroProgress
          height: parent.height
          radius: height / 2
          color: Commons.Color.accent

          Behavior on width {
            NumberAnimation { duration: Style.duration(180); easing.type: Easing.OutCubic }
          }
        }
      }

      Text {
        width: parent.width
        visible: root.stateLabel !== ""
        textFormat: Text.PlainText
        text: root.stateLabel
        color: Util.alpha(Commons.Color.popups.text, 0.6)
        font.family: Style.font.family
        font.pixelSize: Style.font.bodySmall
      }

      Rectangle {
        width: parent.width
        height: Math.max(1, Style.space(1))
        color: Util.alpha(Commons.Color.popups.text, 0.1)
      }

      // Today at a glance.
      Row {
        width: parent.width
        spacing: Style.space(8)

        readonly property real cellWidth: (width - spacing * 2) / 3

        Column {
          width: parent.cellWidth
          spacing: Style.space(2)

          Text {
            textFormat: Text.PlainText
            text: strings.t("popup.workToday")
            color: Util.alpha(Commons.Color.popups.text, 0.55)
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
          }
          Text {
            textFormat: Text.PlainText
            text: root.durationText(root.today.work)
            color: Commons.Color.popups.text
            font.family: Style.font.family
            font.pixelSize: Style.font.subtitle
          }
        }

        Column {
          width: parent.cellWidth
          spacing: Style.space(2)

          Text {
            textFormat: Text.PlainText
            text: strings.t("popup.breakToday")
            color: Util.alpha(Commons.Color.popups.text, 0.55)
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
          }
          Text {
            textFormat: Text.PlainText
            text: root.durationText(root.today.break)
            color: Commons.Color.popups.text
            font.family: Style.font.family
            font.pixelSize: Style.font.subtitle
          }
        }

        Column {
          width: parent.cellWidth
          spacing: Style.space(2)

          Text {
            textFormat: Text.PlainText
            text: strings.t("popup.sessions")
            color: Util.alpha(Commons.Color.popups.text, 0.55)
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
          }
          Text {
            textFormat: Text.PlainText
            text: Commons.I18n.formatNumber(root.today.sessions)
            color: Commons.Color.popups.text
            font.family: Style.font.family
            font.pixelSize: Style.font.subtitle
          }
        }
      }

      // Progress toward the day's goal.
      Column {
        width: parent.width
        spacing: Style.space(4)
        visible: Model.goalSeconds(root.config) > 0

        Item {
          width: parent.width
          height: Math.max(goalLabel.implicitHeight, goalValue.implicitHeight)

          Text {
            id: goalLabel
            anchors.left: parent.left
            anchors.verticalCenter: parent.verticalCenter
            textFormat: Text.PlainText
            text: strings.t("popup.goal")
            color: Util.alpha(Commons.Color.popups.text, 0.55)
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
          }

          Text {
            id: goalValue
            anchors.right: parent.right
            anchors.verticalCenter: parent.verticalCenter
            textFormat: Text.PlainText
            text: root.durationText(root.today.work) + " / " + root.durationText(Model.goalSeconds(root.config))
            color: Util.alpha(Commons.Color.popups.text, 0.75)
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
          }
        }

        Rectangle {
          width: parent.width
          height: Style.space(4)
          radius: height / 2
          color: Util.alpha(Commons.Color.popups.text, 0.12)

          Rectangle {
            width: parent.width * root.goalProgress
            height: parent.height
            radius: height / 2
            color: Commons.Color.accent

            Behavior on width {
              NumberAnimation { duration: Style.duration(180); easing.type: Easing.OutCubic }
            }
          }
        }
      }

      // Work / break: switching saves the session that just ended.
      Row {
        width: parent.width
        spacing: Style.space(6)

        Button {
          width: (parent.width - parent.spacing) / 2
          text: strings.t("action.work")
          selected: root.tracking && root.mode === "work"
          fontFamily: Style.font.family
          fontSize: Style.font.body
          foreground: Commons.Color.popups.text
          accent: Commons.Color.accent
          onClicked: root.startWork()
        }

        Button {
          width: (parent.width - parent.spacing) / 2
          text: strings.t("action.break")
          selected: root.tracking && root.mode === "break"
          fontFamily: Style.font.family
          fontSize: Style.font.body
          foreground: Commons.Color.popups.text
          accent: Commons.Color.accent
          onClicked: root.startBreak()
        }
      }

      Row {
        width: parent.width
        spacing: Style.space(6)

        Button {
          width: (parent.width - parent.spacing * 2) / 3
          text: root.running ? strings.t("action.pause") : strings.t("action.resume")
          fontFamily: Style.font.family
          fontSize: Style.font.bodySmall
          foreground: Commons.Color.popups.text
          accent: Commons.Color.accent
          onClicked: root.togglePause()
        }

        Button {
          width: (parent.width - parent.spacing * 2) / 3
          text: strings.t("action.reset")
          fontFamily: Style.font.family
          fontSize: Style.font.bodySmall
          foreground: Commons.Color.popups.text
          accent: Commons.Color.accent
          onClicked: root.resetSession()
        }

        Button {
          width: (parent.width - parent.spacing * 2) / 3
          text: strings.t("action.stop")
          fontFamily: Style.font.family
          fontSize: Style.font.bodySmall
          foreground: Commons.Color.popups.text
          accent: Commons.Color.accent
          onClicked: root.stopTracking()
        }
      }

      // The week at a glance: one bar per day, today last, accent once that
      // day's goal was met. The streak sits on the caption line beside the
      // week's total.
      Column {
        width: parent.width
        spacing: Style.space(6)

        Item {
          width: parent.width
          height: Math.max(weekLabel.implicitHeight, weekValue.implicitHeight)

          Text {
            id: weekLabel
            anchors.left: parent.left
            anchors.verticalCenter: parent.verticalCenter
            textFormat: Text.PlainText
            text: strings.t("popup.lastSeven")
            color: Util.alpha(Commons.Color.popups.text, 0.45)
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
          }

          Row {
            id: weekValue
            anchors.right: parent.right
            anchors.verticalCenter: parent.verticalCenter
            spacing: Style.space(6)

            Text {
              visible: root.streak > 0
              textFormat: Text.PlainText
              text: strings.t("popup.streak").arg(Commons.I18n.formatNumber(root.streak))
              color: Commons.Color.accent
              font.family: Style.font.family
              font.pixelSize: Style.font.caption
            }

            Text {
              visible: root.streak > 0
              textFormat: Text.PlainText
              text: "·"
              color: Util.alpha(Commons.Color.popups.text, 0.35)
              font.family: Style.font.family
              font.pixelSize: Style.font.caption
            }

            Text {
              textFormat: Text.PlainText
              text: root.durationText(root.week.work)
              color: Util.alpha(Commons.Color.popups.text, 0.55)
              font.family: Style.font.family
              font.pixelSize: Style.font.caption
            }
          }
        }

        Row {
          id: weekStrip
          width: parent.width
          spacing: Style.space(4)

          readonly property real cellWidth: (width - spacing * 6) / 7

          // Bars are drawn against the busiest day, so the shape of the week
          // stays readable whatever the goal is.
          readonly property real peak: {
            var tallest = 1
            for (var i = 0; i < root.days.length; i++) tallest = Math.max(tallest, root.days[i].work)
            return tallest
          }

          Repeater {
            model: root.days

            Item {
              width: weekStrip.cellWidth
              height: Style.space(24)

              Rectangle {
                width: parent.width
                height: Math.max(Style.space(3), parent.height * Math.min(1, modelData.work / weekStrip.peak))
                anchors.bottom: parent.bottom
                radius: Style.space(2)
                color: modelData.goalMet
                  ? Commons.Color.accent
                  : Util.alpha(Commons.Color.popups.text, 0.22)
                opacity: root.selectedDay === "" || root.selectedDay === modelData.day ? 1 : 0.45

                Behavior on opacity {
                  NumberAnimation { duration: Style.duration(140); easing.type: Easing.OutCubic }
                }
              }

              // One click opens that day's numbers below the strip, a second
              // click closes them again.
              MouseArea {
                anchors.fill: parent
                cursorShape: Qt.PointingHandCursor
                onClicked: root.toggleDay(modelData.day)
              }
            }
          }
        }

        Text {
          width: parent.width
          visible: root.selected !== null
          textFormat: Text.PlainText
          wrapMode: Text.WordWrap
          text: root.selected === null ? "" : strings.t("popup.dayDetail")
            .arg(root.dayLabel(root.selectedDay))
            .arg(root.durationText(root.selected.work))
            .arg(root.durationText(root.selected.break))
            .arg(Commons.I18n.formatNumber(root.selected.sessions))
          color: Util.alpha(Commons.Color.popups.text, 0.7)
          font.family: Style.font.family
          font.pixelSize: Style.font.caption
        }
      }
    }
  }
}
