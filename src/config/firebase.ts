import fs from 'node:fs';
import path from 'node:path';
import {
  App,
  ServiceAccount,
  applicationDefault,
  cert,
  getApp,
  getApps,
  initializeApp,
} from 'firebase-admin/app';
import { Firestore, getFirestore } from 'firebase-admin/firestore';
import { logger } from '../shared/logger/logger';
import { EnvConfig, getEnv } from './env';

let firestoreInstance: Firestore | null = null;

interface RawServiceAccountFile {
  project_id?: unknown;
  client_email?: unknown;
  private_key?: unknown;
}

const loadServiceAccountFromFile = (filePath: string): ServiceAccount => {
  const resolvedPath = path.resolve(process.cwd(), filePath);

  if (!fs.existsSync(resolvedPath)) {
    throw new Error('Firebase service account file was not found');
  }

  let parsed: RawServiceAccountFile;
  try {
    const raw = fs.readFileSync(resolvedPath, 'utf8').replace(/^\uFEFF/, '').trim();
    parsed = JSON.parse(raw) as RawServiceAccountFile;
  } catch {
    throw new Error('Firebase service account file is not valid JSON');
  }

  if (
    typeof parsed.project_id !== 'string' ||
    typeof parsed.client_email !== 'string' ||
    typeof parsed.private_key !== 'string'
  ) {
    throw new Error('Firebase service account file is missing required fields');
  }

  return {
    projectId: parsed.project_id,
    clientEmail: parsed.client_email,
    privateKey: parsed.private_key,
  };
};

const createFirebaseApp = (env: EnvConfig): App => {
  if (getApps().length > 0) {
    return getApp();
  }

  if (env.FIRESTORE_EMULATOR_HOST) {
    return initializeApp({
      projectId: env.FIREBASE_PROJECT_ID ?? 'demo-chat-backend',
    });
  }

  if (env.FIREBASE_SERVICE_ACCOUNT_PATH) {
    const serviceAccount = loadServiceAccountFromFile(env.FIREBASE_SERVICE_ACCOUNT_PATH);
    return initializeApp({
      credential: cert(serviceAccount),
      projectId: serviceAccount.projectId,
    });
  }

  if (
    env.FIREBASE_PROJECT_ID &&
    env.FIREBASE_CLIENT_EMAIL &&
    env.FIREBASE_PRIVATE_KEY
  ) {
    return initializeApp({
      credential: cert({
        projectId: env.FIREBASE_PROJECT_ID,
        clientEmail: env.FIREBASE_CLIENT_EMAIL,
        privateKey: env.FIREBASE_PRIVATE_KEY,
      }),
      projectId: env.FIREBASE_PROJECT_ID,
    });
  }

  return initializeApp({
    credential: applicationDefault(),
    projectId: env.FIREBASE_PROJECT_ID,
  });
};

export const initializeFirebase = (): Firestore => {
  if (firestoreInstance) {
    return firestoreInstance;
  }

  const env = getEnv();
  const app = createFirebaseApp(env);
  const db = getFirestore(app);
  db.settings({ ignoreUndefinedProperties: true });

  firestoreInstance = db;
  logger.info('Firebase initialized');
  return firestoreInstance;
};

export const getFirestoreClient = (): Firestore => {
  if (!firestoreInstance) {
    return initializeFirebase();
  }
  return firestoreInstance;
};
