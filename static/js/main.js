import { initialState, reducer, PHASES, STATUS } from "./timer_fsm.js";

const STORAGE_STATE = "pomodoro:state:v1";
const STORAGE_SETTINGS = "pomodoro:settings:v1";

const defaultSettings = {
  focusMs: 25 * 60 * 1000,
  shortBreakMs: 5 * 60 * 1000,
  longBreakMs: 15 * 60 * 1000,
  longEvery: 4,
};

let settings = loadSettings();
let state = hydrateState(settings);
let worker = null;

const els = {
  modeLabel: document.getElementById("mode-label"),
  timeValue: document.getElementById("time-value"),
  progressRing: document.getElementById("progress-ring"),
  startBtn: document.getElementById("start-btn"),
  resetBtn: document.getElementById("reset-btn"),
  skipBtn: document.getElementById("skip-btn"),
  cyclesDone: document.getElementById("cycles-done"),
  focusTime: document.getElementById("focus-time"),
};

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS);
    if (!raw) return { ...defaultSettings };
    return { ...defaultSettings, ...JSON.parse(raw) };
  } catch (e) {
    console.warn("設定の読み込みに失敗しました", e);
    return { ...defaultSettings };
  }
}

function hydrateState(currentSettings) {
  try {
    const raw = localStorage.getItem(STORAGE_STATE);
    if (!raw) return initialState(currentSettings);
    const stored = JSON.parse(raw);
    let next = { ...initialState(currentSettings), ...stored };
    if (next.status === STATUS.RUNNING && next.startedAt) {
      const remaining = Math.max(0, next.durationMs - (Date.now() - next.startedAt));
      next.remainingMs = remaining;
      if (remaining <= 0) {
        next.status = STATUS.FINISHED;
        next.startedAt = null;
      } else {
        next.startedAt = Date.now() - (next.durationMs - next.remainingMs);
      }
    }
    return next;
  } catch (e) {
    console.warn("状態の復元に失敗しました", e);
    return initialState(currentSettings);
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(settings));
    localStorage.setItem(STORAGE_STATE, JSON.stringify(state));
  } catch (e) {
    console.warn("保存に失敗しました", e);
  }
}

function ensureWorker() {
  if (!worker) {
    worker = new Worker("/static/js/worker_timer.js");
    worker.onmessage = (evt) => {
      if (evt.data?.type !== "tick") return;
      state = reducer(state, { type: "TICK", now: evt.data.now });
      if (state.status === STATUS.FINISHED) {
        stopWorker();
        updateUI();
        persist();
        handleCompletion();
        return;
      }
      updateUI();
      persist();
    };
  }
}

function startWorker() {
  ensureWorker();
  worker.postMessage({ type: "start", interval: 250 });
}

function stopWorker() {
  if (worker) {
    worker.postMessage({ type: "stop" });
  }
}

function msToTime(ms) {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(totalSec / 60)
    .toString()
    .padStart(2, "0");
  const s = (totalSec % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function phaseLabel(phase) {
  switch (phase) {
    case PHASES.FOCUS:
      return "作業";
    case PHASES.SHORT_BREAK:
      return "短い休憩";
    case PHASES.LONG_BREAK:
      return "長い休憩";
    default:
      return "";
  }
}

function updateUI() {
  const progress = state.durationMs ? state.remainingMs / state.durationMs : 0;
  els.progressRing.style.setProperty("--progress", Math.max(0, Math.min(1, progress)));
  els.timeValue.textContent = msToTime(state.remainingMs);
  els.modeLabel.textContent = phaseLabel(state.phase);

  if (state.status === STATUS.RUNNING) {
    els.startBtn.textContent = "一時停止";
  } else if (state.status === STATUS.PAUSED) {
    els.startBtn.textContent = "再開";
  } else {
    els.startBtn.textContent = "開始";
  }

  els.skipBtn.disabled = state.status === STATUS.IDLE;

  const completedFocusMs = state.cycleCount * settings.focusMs;
  const activeFocusMs = state.phase === PHASES.FOCUS ? state.durationMs - state.remainingMs : 0;
  const focusMinutes = Math.floor((completedFocusMs + activeFocusMs) / 60000);
  els.cyclesDone.textContent = state.cycleCount.toString();
  els.focusTime.textContent = `${focusMinutes}分`;
}

function startPhase(phase, cycleCount = state.cycleCount) {
  const durationMs =
    phase === PHASES.FOCUS
      ? settings.focusMs
      : phase === PHASES.SHORT_BREAK
      ? settings.shortBreakMs
      : settings.longBreakMs;

  state = reducer(state, {
    type: "START",
    phase,
    durationMs,
    now: Date.now(),
    cycleCount,
    longEvery: settings.longEvery,
  });
  startWorker();
  updateUI();
  persist();
}

function pause() {
  state = reducer(state, { type: "PAUSE", now: Date.now() });
  stopWorker();
  updateUI();
  persist();
}

function resume() {
  state = reducer(state, { type: "RESUME", now: Date.now() });
  startWorker();
  updateUI();
  persist();
}

function resetAll() {
  stopWorker();
  state = initialState(settings);
  updateUI();
  persist();
}

function handleCompletion() {
  if (state.phase === PHASES.FOCUS) {
    const nextCycle = state.cycleCount + 1;
    const useLong = nextCycle % settings.longEvery === 0;
    startPhase(useLong ? PHASES.LONG_BREAK : PHASES.SHORT_BREAK, nextCycle);
  } else {
    startPhase(PHASES.FOCUS, state.cycleCount);
  }
}

function skip() {
  state = reducer(state, { type: "SKIP" });
  stopWorker();
  updateUI();
  persist();
  handleCompletion();
}

function handleStartClick() {
  if (state.status === STATUS.RUNNING) {
    pause();
    return;
  }
  if (state.status === STATUS.PAUSED) {
    resume();
    return;
  }
  startPhase(state.phase || PHASES.FOCUS, state.cycleCount);
}

function bindEvents() {
  els.startBtn.addEventListener("click", handleStartClick);
  els.resetBtn.addEventListener("click", resetAll);
  els.skipBtn.addEventListener("click", skip);
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      handleStartClick();
    }
    if (e.key?.toLowerCase() === "s") {
      e.preventDefault();
      skip();
    }
    if (e.key?.toLowerCase() === "r") {
      e.preventDefault();
      resetAll();
    }
  });
}

bindEvents();
updateUI();
if (state.status === STATUS.RUNNING) {
  startWorker();
}
