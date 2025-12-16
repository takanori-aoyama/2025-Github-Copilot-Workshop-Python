import assert from "assert";
import { initialState, reducer, PHASES, STATUS } from "../../static/js/timer_fsm.js";

const now = (t) => t;

function startFocus(settings, t = 0) {
  return reducer(initialState(settings), {
    type: "START",
    phase: PHASES.FOCUS,
    durationMs: settings.focusMs,
    now: now(t),
    cycleCount: 0,
  });
}

const settings = {
  focusMs: 25 * 60 * 1000,
  shortBreakMs: 5 * 60 * 1000,
  longBreakMs: 15 * 60 * 1000,
  longEvery: 4,
};

// START → RUNNING with proper durations
{
  const state = startFocus(settings, 1000);
  assert.equal(state.status, STATUS.RUNNING);
  assert.equal(state.phase, PHASES.FOCUS);
  assert.equal(state.remainingMs, settings.focusMs);
  assert.equal(state.durationMs, settings.focusMs);
}

// PAUSE computes remaining and switches status
{
  const started = startFocus(settings, 0);
  const paused = reducer(started, { type: "PAUSE", now: now(2000) });
  assert.equal(paused.status, STATUS.PAUSED);
  assert(paused.remainingMs < started.durationMs);
}

// RESUME anchors startedAt so elapsed resumes from remaining
{
  const started = startFocus(settings, 0);
  const paused = reducer(started, { type: "PAUSE", now: now(5000) });
  const resumed = reducer(paused, { type: "RESUME", now: now(8000) });
  // After resume, elapsed 0 at now=8000, so remaining stays same
  const tick = reducer(resumed, { type: "TICK", now: now(8000 + 1000) });
  assert.equal(tick.status, STATUS.RUNNING);
  assert.equal(tick.remainingMs, paused.remainingMs - 1000);
}

// TICK drives to FINISHED when remaining <= 0
{
  const shortSettings = { ...settings, focusMs: 3000 };
  const started = reducer(initialState(shortSettings), {
    type: "START",
    phase: PHASES.FOCUS,
    durationMs: 3000,
    now: now(0),
  });
  const done = reducer(started, { type: "TICK", now: now(4000) });
  assert.equal(done.status, STATUS.FINISHED);
  assert.equal(done.remainingMs, 0);
}

// SKIP immediately finishes
{
  const started = startFocus(settings, 0);
  const skipped = reducer(started, { type: "SKIP" });
  assert.equal(skipped.status, STATUS.FINISHED);
  assert.equal(skipped.remainingMs, 0);
}

// RESET returns to initial state
{
  const started = startFocus(settings, 0);
  const reset = reducer(started, { type: "RESET", settings });
  const init = initialState(settings);
  assert.deepEqual({ ...reset, startedAt: null, pausedAt: null }, { ...init, startedAt: null, pausedAt: null });
}

// SET_DURATION clamps remaining to new duration
{
  const started = startFocus(settings, 0);
  const updated = reducer(started, { type: "SET_DURATION", durationMs: 1000, remainingMs: 5000 });
  assert.equal(updated.durationMs, 1000);
  assert.equal(updated.remainingMs, 1000);
}

console.log("timer_fsm tests passed");
