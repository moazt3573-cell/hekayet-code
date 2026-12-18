import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveFirebaseClientConfig } from '../firebaseConfig';

const BUNDLED_FALLBACK = {
  apiKey: 'bundled-api-key',
  authDomain: 'plucky-tractor-s3kqt.firebaseapp.com',
  projectId: 'plucky-tractor-s3kqt',
  storageBucket: 'plucky-tractor-s3kqt.firebasestorage.app',
  messagingSenderId: '1003830346105',
  appId: '1:1003830346105:web:bundled',
  firestoreDatabaseId: 'ai-studio-95ae8cd2-ea95-430d-875e-a817786f5d4a',
};

test('resolveFirebaseClientConfig falls back to bundled config when env vars are unset or blank', () => {
  const resolved = resolveFirebaseClientConfig(
    {
      apiKey: '',
      authDomain: '   ',
      projectId: undefined,
    },
    BUNDLED_FALLBACK,
  );

  assert.deepEqual(resolved, BUNDLED_FALLBACK);
});

test('resolveFirebaseClientConfig uses all VITE_FIREBASE_* overrides and defaults database ID for a different project', () => {
  const resolved = resolveFirebaseClientConfig(
    {
      apiKey: 'custom-key',
      authDomain: 'hekayet-code.firebaseapp.com',
      projectId: 'hekayet-code',
      storageBucket: 'hekayet-code.firebasestorage.app',
      messagingSenderId: '999999',
      appId: '1:999999:web:custom',
    },
    BUNDLED_FALLBACK,
  );

  assert.deepEqual(resolved, {
    apiKey: 'custom-key',
    authDomain: 'hekayet-code.firebaseapp.com',
    projectId: 'hekayet-code',
    storageBucket: 'hekayet-code.firebasestorage.app',
    messagingSenderId: '999999',
    appId: '1:999999:web:custom',
    firestoreDatabaseId: '(default)',
  });
});

test('resolveFirebaseClientConfig honors explicit VITE_FIREBASE_DATABASE_ID and keeps bundled DB when env project matches bundled project', () => {
  const explicitDb = resolveFirebaseClientConfig(
    {
      projectId: 'hekayet-code',
      firestoreDatabaseId: 'custom-named-db',
    },
    BUNDLED_FALLBACK,
  );
  assert.equal(explicitDb.firestoreDatabaseId, 'custom-named-db');

  const sameProjectWithoutDbOverride = resolveFirebaseClientConfig(
    {
      projectId: 'plucky-tractor-s3kqt',
      firestoreDatabaseId: '',
    },
    BUNDLED_FALLBACK,
  );
  assert.equal(
    sameProjectWithoutDbOverride.firestoreDatabaseId,
    BUNDLED_FALLBACK.firestoreDatabaseId,
  );
});
