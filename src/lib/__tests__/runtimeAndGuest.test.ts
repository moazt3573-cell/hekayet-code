import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearGuestProgress,
  getGuestCompletedSteps,
  getGuestLastLesson,
  getGuestTotalXp,
  loadGuestProgress,
  markGuestLessonCompleted,
  markGuestStepCompleted,
  saveGuestLessonPosition,
} from '../guestProgress';

function installMockLocalStorage() {
  const store = new Map<string, string>();
  (globalThis as Record<string, unknown>).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
  };
}

test('guestProgress persists step position, deduplicates step XP, and records lesson completion in localStorage', () => {
  installMockLocalStorage();
  clearGuestProgress();

  assert.equal(getGuestTotalXp(), 0);
  assert.equal(getGuestLastLesson('python'), null);

  saveGuestLessonPosition('python', '1.1', 3);
  assert.deepEqual(getGuestLastLesson('python'), { lessonId: '1.1', stepIndex: 3 });

  markGuestStepCompleted('python', '1.1', 2, 10);
  // Repeating the same step does not double-award XP
  markGuestStepCompleted('python', '1.1', 2, 10);
  assert.equal(getGuestTotalXp(), 10);
  assert.deepEqual(getGuestCompletedSteps('python', '1.1'), [2]);

  markGuestLessonCompleted('python', '1.1', 50, '1.2');
  assert.equal(getGuestTotalXp(), 60);
  const loaded = loadGuestProgress();
  assert.deepEqual(loaded.completedLessonsByLang.python, ['1.1']);
  assert.deepEqual(loaded.lastLessonByLang.python, { lessonId: '1.2', stepIndex: 0 });
});
