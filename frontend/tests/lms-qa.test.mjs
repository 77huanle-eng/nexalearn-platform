import assert from 'node:assert/strict';
import test from 'node:test';
import { authRouteState } from '../src/utils/authRouteState.js';
import { recordStudySession, syncStreakFromBackend } from '../src/utils/streakManager.js';

test('dashboard reload waits for restoration and checks server-supplied roles', () => {
  const state = { isAuthInitialized: false, isAuthenticated: false, user: null, allowedRoles: [] };
  assert.equal(authRouteState(state), 'loading');
  assert.equal(authRouteState({ ...state, isAuthInitialized: true, authInitializationError: true }), 'retry');
  assert.equal(authRouteState({ ...state, isAuthInitialized: true }), 'login');
  const learner = { ...state, isAuthInitialized: true, isAuthenticated: true, user: { role: 'STUDENT' } };
  assert.equal(authRouteState(learner), 'allowed');
  assert.equal(authRouteState({ ...learner, allowedRoles: ['ADMIN'] }), 'forbidden');
  assert.equal(authRouteState({ ...learner, user: { role: 'INSTRUCTOR' }, allowedRoles: ['INSTRUCTOR'] }), 'allowed');
  assert.equal(authRouteState({ ...learner, user: { role: 'ADMIN' }, allowedRoles: ['ADMIN'] }), 'allowed');
});

test('dashboard stats use server totals and ignore browser-only activity', () => {
  const storage = new Map();
  globalThis.localStorage = {
    getItem: (key) => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
  };
  recordStudySession({ minutes: 30, courseId: 1, lessonId: 1 });
  const server = { current_streak: 1, total_active_days: 1, week_study_seconds: 180, week_lessons_completed: 1 };
  const metrics = syncStreakFromBackend(server);
  assert.equal(metrics.streakDays, 1);
  assert.equal(metrics.weekStudyHours, '0.05');
  assert.equal(metrics.weekLessonsCount, 1);
  assert.equal(syncStreakFromBackend(server).weekLessonsCount, 1);
  delete globalThis.localStorage;
});
