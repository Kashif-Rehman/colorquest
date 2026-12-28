import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import { PaletteId, PersistedStudioState, SceneId } from '../types';
import { PALETTES } from '../data/palettes';
import { getAllPlayableScenes } from '../data/scenes';

type SceneProgress = PersistedStudioState['scenes'][SceneId];

const SAFE_ID_RE = /^[a-zA-Z0-9_-]+$/;

function sanitizeShortId(id: string | undefined, fallback: string): string {
  if (id && id.length <= 64 && SAFE_ID_RE.test(id)) return id;
  return fallback;
}

function sanitizeRegionIds(ids: unknown): number[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<number>();
  const out: number[] = [];
  for (const val of ids) {
    if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 100000 && !seen.has(val)) {
      seen.add(val);
      out.push(val);
      if (out.length >= 2000) break;
    }
  }
  return out;
}

function sanitizeDateLabel(raw: string | undefined): string {
  const s = (raw ?? '').trim().slice(0, 40);
  return s || 'Today';
}

function sanitizeInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.min(max, Math.max(min, Math.floor(val)));
  }
  return fallback;
}

function validPaletteId(raw: string | undefined, fallback: PaletteId): PaletteId {
  return PALETTES.some((p) => p.id === raw) ? (raw as PaletteId) : fallback;
}

function validSceneId(raw: string | undefined, fallback: SceneId): SceneId {
  return getAllPlayableScenes().some((s) => s.id === raw) ? (raw as SceneId) : fallback;
}

export async function syncProfileToCloud(
  user: User,
  state: PersistedStudioState,
  isNewProfile?: boolean
): Promise<void> {
  if (!user.emailVerified) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName ?? 'Painter').trim().slice(0, 120) || 'Painter';
  const email = (user.email ?? '').trim().slice(0, 254);

  const mutableFields = {
    displayName,
    email,
    activeSceneId: sanitizeShortId(state.activeSceneId, 'worldmap'),
    activePaletteId: sanitizeShortId(state.activePaletteId, 'coral-lagoon'),
    alphabetHints: Boolean(state.preferences.alphabetHints),
    hideLettersAfterFill: Boolean(state.preferences.hideLettersAfterFill),
    gentleBrushSound: Boolean(state.preferences.gentleBrushSound),
    darkMode: Boolean(state.preferences.darkMode),
    streakDays: sanitizeInt(state.streakDays, 1, 100000, 1),
    lastSavedDate: sanitizeDateLabel(state.lastSavedDate),
    dailyCompleted: Boolean(state.dailyCompleted),
    updatedAt: serverTimestamp(),
  };

  try {
    let shouldCreate = isNewProfile;
    if (shouldCreate === undefined) {
      const snap = await getDoc(ref);
      shouldCreate = !snap.exists();
    }

    if (shouldCreate) {
      await setDoc(ref, {
        ownerId: user.uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, mutableFields);
    }
  } catch (error) {
    handleFirestoreError(error, isNewProfile ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function syncSceneToCloud(
  user: User,
  sceneId: SceneId,
  progress: SceneProgress
): Promise<void> {
  if (!user.emailVerified) return;
  const cleanSceneId = sanitizeShortId(sceneId, '');
  if (!cleanSceneId) return;

  const path = `users/${user.uid}/scenes/${cleanSceneId}`;
  const ref = doc(db, 'users', user.uid, 'scenes', cleanSceneId);
  const regionIds = sanitizeRegionIds(progress.completedRegionIds);
  const totalRegions = sanitizeInt(progress.totalRegions, 0, 5000, regionIds.length);
  const savedAt = sanitizeDateLabel(progress.savedAt);

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        sceneId: cleanSceneId,
        completedRegionIds: regionIds,
        totalRegions,
        sampleFilled: Boolean(progress.sampleFilled),
        savedAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        completedRegionIds: regionIds,
        totalRegions,
        sampleFilled: Boolean(progress.sampleFilled),
        savedAt,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSceneInCloud(user: User, sceneId: SceneId): Promise<void> {
  if (!user.emailVerified) return;
  const cleanSceneId = sanitizeShortId(sceneId, '');
  if (!cleanSceneId) return;
  const path = `users/${user.uid}/scenes/${cleanSceneId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'scenes', cleanSceneId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllScenesInCloud(user: User): Promise<void> {
  if (!user.emailVerified) return;
  const colPath = `users/${user.uid}/scenes`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'scenes'),
      where('ownerId', '==', user.uid),
      limit(100)
    );
    const snap = await getDocs(q);
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, colPath);
  }
}

export interface CloudMergeResult {
  mergedState: PersistedStudioState;
  scenesSyncedCount: number;
}

export async function loadAndMergeCloudState(
  user: User,
  localState: PersistedStudioState
): Promise<CloudMergeResult> {
  const profilePath = `users/${user.uid}`;
  const scenesPath = `users/${user.uid}/scenes`;
  let profileData: Record<string, unknown> | null = null;

  try {
    const profileSnap = await getDoc(doc(db, 'users', user.uid));
    profileData = profileSnap.exists() ? (profileSnap.data() as Record<string, unknown>) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  let cloudScenes: Record<string, Partial<SceneProgress>> = {};
  try {
    const q = query(
      collection(db, 'users', user.uid, 'scenes'),
      where('ownerId', '==', user.uid),
      limit(100)
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const sId = typeof d.sceneId === 'string' ? d.sceneId : docSnap.id;
      cloudScenes[sId] = {
        completedRegionIds: sanitizeRegionIds(d.completedRegionIds),
        totalRegions: typeof d.totalRegions === 'number' ? d.totalRegions : undefined,
        sampleFilled: Boolean(d.sampleFilled),
        savedAt: typeof d.savedAt === 'string' ? d.savedAt : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, scenesPath);
  }

  const mergedScenes = { ...localState.scenes } as PersistedStudioState['scenes'];
  const scenesToPush: SceneId[] = [];

  for (const scene of getAllPlayableScenes()) {
    const loc = localState.scenes[scene.id];
    const cld = cloudScenes[scene.id];
    const locIds = sanitizeRegionIds(loc?.completedRegionIds);
    const cldIds = sanitizeRegionIds(cld?.completedRegionIds);

    // Union of painted regions so nothing is ever lost when moving between phones
    const unionSet = new Set<number>([...cldIds, ...locIds]);
    const unionIds = Array.from(unionSet).sort((a, b) => a - b);
    const sampleFilled = Boolean(loc?.sampleFilled || cld?.sampleFilled);
    const totalRegions = Math.max(loc?.totalRegions ?? 0, cld?.totalRegions ?? 0) || undefined;
    const savedAt = unionIds.length > 0 || sampleFilled ? cld?.savedAt ?? loc?.savedAt ?? 'Synced' : undefined;

    mergedScenes[scene.id] = {
      fills: loc?.fills ?? {},
      completedRegionIds: unionIds,
      totalRegions,
      sampleFilled,
      brushDataUrl: loc?.brushDataUrl,
      savedAt,
    };

    const hasLocalWork = locIds.length > 0 || Boolean(loc?.sampleFilled);
    const cloudNeedsUpdate =
      !cld || unionIds.length > cldIds.length || (sampleFilled && !cld.sampleFilled);
    if (hasLocalWork && cloudNeedsUpdate) {
      scenesToPush.push(scene.id);
    }
  }

  const mergedState: PersistedStudioState = {
    version: 8,
    activeSceneId: profileData
      ? validSceneId(profileData.activeSceneId as string | undefined, localState.activeSceneId)
      : localState.activeSceneId,
    activePaletteId: profileData
      ? validPaletteId(profileData.activePaletteId as string | undefined, localState.activePaletteId)
      : localState.activePaletteId,
    preferences: {
      alphabetHints:
        profileData && typeof profileData.alphabetHints === 'boolean'
          ? profileData.alphabetHints
          : localState.preferences.alphabetHints,
      hideLettersAfterFill:
        profileData && typeof profileData.hideLettersAfterFill === 'boolean'
          ? profileData.hideLettersAfterFill
          : localState.preferences.hideLettersAfterFill,
      gentleBrushSound:
        profileData && typeof profileData.gentleBrushSound === 'boolean'
          ? profileData.gentleBrushSound
          : localState.preferences.gentleBrushSound,
      darkMode:
        profileData && typeof profileData.darkMode === 'boolean'
          ? profileData.darkMode
          : localState.preferences.darkMode,
    },
    streakDays: Math.max(
      localState.streakDays,
      profileData && typeof profileData.streakDays === 'number' ? profileData.streakDays : 1
    ),
    lastSavedDate:
      profileData && typeof profileData.lastSavedDate === 'string'
        ? profileData.lastSavedDate
        : localState.lastSavedDate,
    dailyCompleted: Boolean(localState.dailyCompleted || profileData?.dailyCompleted),
    scenes: mergedScenes,
  };

  // Master Gate: always ensure parent /users/{uid} exists before writing any /scenes/{sceneId}
  await syncProfileToCloud(user, mergedState, !profileData);

  // Push any merged local scenes that were missing or behind in the cloud (sequentially to stay gentle on quota)
  for (const sId of scenesToPush) {
    await syncSceneToCloud(user, sId, mergedScenes[sId]);
  }

  return {
    mergedState,
    scenesSyncedCount: Object.keys(cloudScenes).length + scenesToPush.length,
  };
}
