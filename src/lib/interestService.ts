import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { LanguageId } from '../types/user';

const LOCAL_INTEREST_PREFIX = 'hc_lang_interests_v1_';

function readLocalInterests(uid?: string | null): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(`${LOCAL_INTEREST_PREFIX}${uid || 'guest'}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function writeLocalInterests(uid: string | null | undefined, map: Record<string, boolean>): void {
  try {
    localStorage.setItem(`${LOCAL_INTEREST_PREFIX}${uid || 'guest'}`, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

export async function loadUserInterests(uid: string | null | undefined): Promise<Record<string, boolean>> {
  const local = readLocalInterests(uid);
  if (!uid) return local;

  try {
    const snap = await getDocs(collection(db, 'users', uid, 'interests'));
    const merged: Record<string, boolean> = { ...local };
    snap.forEach((docSnap) => {
      const data = docSnap.data() as { langId?: string; interested?: boolean };
      if (data.interested !== false) {
        merged[data.langId || docSnap.id] = true;
      }
    });
    writeLocalInterests(uid, merged);
    return merged;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/interests`);
    return local;
  }
}

export async function saveLanguageInterest(
  uid: string,
  langId: LanguageId,
): Promise<Record<string, boolean>> {
  const next = { ...readLocalInterests(uid), [langId]: true };
  writeLocalInterests(uid, next);

  const docRef = doc(db, 'users', uid, 'interests', langId);
  try {
    const existing = await getDoc(docRef);
    if (existing.exists()) {
      await updateDoc(docRef, {
        interested: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        uid,
        langId,
        interested: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/interests/${langId}`);
    throw err;
  }

  return next;
}
