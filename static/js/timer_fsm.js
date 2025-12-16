export const PHASES = {
  FOCUS: "focus",
  SHORT_BREAK: "short_break",
  LONG_BREAK: "long_break",
};

export const STATUS = {
  IDLE: "idle",
  RUNNING: "running",
  PAUSED: "paused",
  FINISHED: "finished",
};

export function initialState(settings) {
  return {
    status: STATUS.IDLE,
    phase: PHASES.FOCUS,
    durationMs: settings.focusMs,
    remainingMs: settings.focusMs,
    startedAt: null,
    pausedAt: null,
    cycleCount: 0,
    longEvery: settings.longEvery,
  };
}

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

function computeRemaining(state, now) {
  if (state.status !== STATUS.RUNNING || state.startedAt === null) return state.remainingMs;
  const elapsed = now - state.startedAt;
  return Math.max(0, state.durationMs - elapsed);
}

export function reducer(state, event) {
  switch (event.type) {
    case "START": {
      return {
        ...state,
        status: STATUS.RUNNING,
        phase: event.phase,
        durationMs: event.durationMs,
        remainingMs: event.durationMs,
        startedAt: event.now,
        pausedAt: null,
        cycleCount:
          event.cycleCount !== undefined && event.cycleCount !== null
            ? event.cycleCount
            : state.cycleCount !== undefined && state.cycleCount !== null
            ? state.cycleCount
            : 0,
        longEvery:
          event.longEvery !== undefined && event.longEvery !== null
            ? event.longEvery
            : state.longEvery,
      };
    }
    case "PAUSE": {
      if (state.status !== STATUS.RUNNING) return state;
      const remainingMs = computeRemaining(state, event.now);
      return {
        ...state,
        status: STATUS.PAUSED,
        remainingMs,
        pausedAt: event.now,
        startedAt: null,
      };
    }
    case "RESUME": {
      if (state.status !== STATUS.PAUSED) return state;
      const anchor = event.now - (state.durationMs - state.remainingMs);
      return {
        ...state,
        status: STATUS.RUNNING,
        startedAt: anchor,
        pausedAt: null,
      };
    }
    case "RESET": {
      const nextSettings =
        event.settings !== undefined && event.settings !== null
          ? event.settings
          : {
              focusMs: state.durationMs,
              longEvery: state.longEvery,
            };
      return initialState(nextSettings);
    }
    case "SKIP": {
      return {
        ...state,
        status: STATUS.FINISHED,
        remainingMs: 0,
        startedAt: null,
        pausedAt: null,
      };
    }
    case "TICK": {
      if (state.status !== STATUS.RUNNING) return state;
      const remainingMs = computeRemaining(state, event.now);
      return {
        ...state,
        remainingMs,
        status: remainingMs <= 0 ? STATUS.FINISHED : STATUS.RUNNING,
      };
    }
    case "SET_DURATION": {
      return {
        ...state,
        durationMs: event.durationMs,
        remainingMs: clamp(
          event.remainingMs !== undefined && event.remainingMs !== null
            ? event.remainingMs
            : state.remainingMs,
          0,
          event.durationMs,
        ),
      };
    }
    default:
      return state;
  }
}
