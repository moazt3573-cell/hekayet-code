export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId: string;
}

export interface FirebaseEnvInputs {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  firestoreDatabaseId?: string;
}

function cleanEnv(value: string | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function resolveFirebaseClientConfig(
  env: FirebaseEnvInputs,
  fallback: Partial<FirebaseClientConfig> & {
    apiKey: string;
    authDomain: string;
    projectId: string;
    storageBucket: string;
    messagingSenderId: string;
    appId: string;
    firestoreDatabaseId?: string;
  },
): FirebaseClientConfig {
  const envApiKey = cleanEnv(env.apiKey);
  const envAuthDomain = cleanEnv(env.authDomain);
  const envProjectId = cleanEnv(env.projectId);
  const envStorageBucket = cleanEnv(env.storageBucket);
  const envMessagingSenderId = cleanEnv(env.messagingSenderId);
  const envAppId = cleanEnv(env.appId);
  const envDatabaseId = cleanEnv(env.firestoreDatabaseId);

  const projectId = envProjectId || fallback.projectId;
  const hasDifferentEnvProject = Boolean(envProjectId && envProjectId !== fallback.projectId);

  const firestoreDatabaseId =
    envDatabaseId ||
    (hasDifferentEnvProject ? '(default)' : fallback.firestoreDatabaseId || '(default)');

  return {
    apiKey: envApiKey || fallback.apiKey,
    authDomain: envAuthDomain || fallback.authDomain,
    projectId,
    storageBucket: envStorageBucket || fallback.storageBucket,
    messagingSenderId: envMessagingSenderId || fallback.messagingSenderId,
    appId: envAppId || fallback.appId,
    firestoreDatabaseId,
  };
}
