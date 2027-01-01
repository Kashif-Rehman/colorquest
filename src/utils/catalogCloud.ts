import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  CatalogSceneDoc,
  DailyTaskDoc,
  PaletteId,
  SceneCategory,
  SceneDef,
  SceneDifficulty,
} from '../types';
import { SCENE_CATEGORIES } from '../data/scenes';

export const ADMIN_EMAIL = 'iaamfirst@gmail.com';

const SAFE_ID_RE = /^[a-zA-Z0-9_-]+$/;
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isAdminUser(user: User | null | undefined): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );
}

export function slugifySceneId(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || `scene-${Date.now().toString(36)}`;
}

export function catalogDocToSceneDef(d: CatalogSceneDoc): SceneDef {
  const catLabel =
    SCENE_CATEGORIES.find((c) => c.id === d.category)?.label ?? 'Cloud Collection';
  return {
    id: d.sceneId,
    title: d.title,
    shortTitle: d.title.slice(0, 18),
    subtitle: `${d.difficulty} · Cloud Canvas`,
    category: d.category,
    categoryLabel: catLabel,
    letterRange: d.letterRange || '1–60',
    viewBox: '0 0 1280 720',
    previewImage: d.previewImage,
    lineArtImage: d.lineArtImage || undefined,
    extractInkFromPreview: d.extractInkFromPreview || !d.lineArtImage,
    difficulty: d.difficulty,
    preferredPalette: (d.preferredPalette || undefined) as PaletteId | undefined,
    description: d.description || `${d.title} from ${catLabel}.`,
    regions: [],
    decorations: [],
  };
}

export async function fetchDailyTasksFromCloud(): Promise<DailyTaskDoc[]> {
  const path = 'dailyTasks';
  try {
    const q = query(
      collection(db, path),
      orderBy('dateKey', 'asc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        dateKey: String(d.dateKey ?? docSnap.id),
        sceneId: String(d.sceneId ?? 'worldmap'),
        title: String(d.title ?? 'Daily Canvas'),
        description: String(d.description ?? ''),
        rewardName: String(d.rewardName ?? 'Golden Compass'),
        difficulty: (d.difficulty as SceneDifficulty) ?? 'Medium',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveDailyTaskToCloud(user: User, task: DailyTaskDoc): Promise<void> {
  if (!isAdminUser(user)) throw new Error('Only the verified admin can manage daily tasks.');
  if (!DATE_KEY_RE.test(task.dateKey)) throw new Error('Date must use YYYY-MM-DD format.');
  if (!SAFE_ID_RE.test(task.sceneId)) throw new Error('Invalid scene ID.');

  const path = `dailyTasks/${task.dateKey}`;
  const ref = doc(db, 'dailyTasks', task.dateKey);
  const payload = {
    sceneId: task.sceneId.slice(0, 64),
    title: task.title.trim().slice(0, 100) || 'Daily Canvas',
    description: task.description.trim().slice(0, 280),
    rewardName: task.rewardName.trim().slice(0, 60) || 'Golden Compass',
    difficulty: task.difficulty,
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        dateKey: task.dateKey,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteDailyTaskFromCloud(user: User, dateKey: string): Promise<void> {
  if (!isAdminUser(user)) throw new Error('Only the verified admin can delete daily tasks.');
  if (!DATE_KEY_RE.test(dateKey)) return;
  const path = `dailyTasks/${dateKey}`;
  try {
    await deleteDoc(doc(db, 'dailyTasks', dateKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Atomically seeds up to 50 daily task documents into Firestore in one writeBatch.
 */
export async function seedDailyTasksBatch(user: User, tasks: DailyTaskDoc[]): Promise<number> {
  if (!isAdminUser(user)) throw new Error('Only the verified admin can seed daily tasks.');
  const path = 'dailyTasks';
  try {
    const slice = tasks.slice(0, 50);
    // Check existing docs so updates preserve immutable createdAt
    const existingSnap = await getDocs(
      query(collection(db, path), orderBy('dateKey', 'asc'), limit(100))
    );
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));

    const batch = writeBatch(db);
    for (const task of slice) {
      if (!DATE_KEY_RE.test(task.dateKey) || !SAFE_ID_RE.test(task.sceneId)) continue;
      const ref = doc(db, path, task.dateKey);
      if (existingIds.has(task.dateKey)) {
        batch.update(ref, {
          sceneId: task.sceneId.slice(0, 64),
          title: task.title.trim().slice(0, 100),
          description: task.description.trim().slice(0, 280),
          rewardName: task.rewardName.trim().slice(0, 60),
          difficulty: task.difficulty,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          dateKey: task.dateKey,
          sceneId: task.sceneId.slice(0, 64),
          title: task.title.trim().slice(0, 100),
          description: task.description.trim().slice(0, 280),
          rewardName: task.rewardName.trim().slice(0, 60),
          difficulty: task.difficulty,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
    return slice.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchCatalogScenesFromCloud(
  includeDrafts: boolean
): Promise<CatalogSceneDoc[]> {
  const path = 'catalogScenes';
  try {
    const q = includeDrafts
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('published', '==', true), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        sceneId: String(d.sceneId ?? docSnap.id),
        title: String(d.title ?? 'Untitled Canvas'),
        category: (d.category as SceneCategory) ?? 'map',
        difficulty: (d.difficulty as SceneDifficulty) ?? 'Medium',
        letterRange: String(d.letterRange ?? '1–60'),
        description: String(d.description ?? ''),
        previewImage: String(d.previewImage ?? ''),
        lineArtImage: String(d.lineArtImage ?? ''),
        extractInkFromPreview: Boolean(d.extractInkFromPreview),
        preferredPalette: String(d.preferredPalette ?? '') as PaletteId | '',
        published: Boolean(d.published),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCatalogSceneToCloud(
  user: User,
  scene: CatalogSceneDoc
): Promise<void> {
  if (!isAdminUser(user)) throw new Error('Only the verified admin can publish maps.');
  if (!SAFE_ID_RE.test(scene.sceneId)) {
    throw new Error('Scene ID can only contain letters, numbers, dashes, and underscores.');
  }
  if (!scene.previewImage.startsWith('https://')) {
    throw new Error('Preview Image URL must start with https://');
  }
  if (scene.lineArtImage && !scene.lineArtImage.startsWith('https://')) {
    throw new Error('Line-Art Image URL must start with https:// (or leave blank).');
  }

  const path = `catalogScenes/${scene.sceneId}`;
  const ref = doc(db, 'catalogScenes', scene.sceneId);
  const payload = {
    title: scene.title.trim().slice(0, 80),
    category: scene.category,
    difficulty: scene.difficulty,
    letterRange: (scene.letterRange || '1–60').trim().slice(0, 16),
    description: scene.description.trim().slice(0, 280),
    previewImage: scene.previewImage.trim().slice(0, 600),
    lineArtImage: scene.lineArtImage.trim().slice(0, 600),
    extractInkFromPreview: Boolean(scene.extractInkFromPreview || !scene.lineArtImage.trim()),
    preferredPalette: scene.preferredPalette.slice(0, 64),
    published: Boolean(scene.published),
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        sceneId: scene.sceneId,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCatalogSceneFromCloud(user: User, sceneId: string): Promise<void> {
  if (!isAdminUser(user)) throw new Error('Only the verified admin can delete cloud maps.');
  if (!SAFE_ID_RE.test(sceneId)) return;
  const path = `catalogScenes/${sceneId}`;
  try {
    await deleteDoc(doc(db, 'catalogScenes', sceneId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const HIDDEN_SCENES_CACHE_KEY = 'colorquest_hidden_scene_ids_v1';
const MAX_HIDDEN_SCENES = 500;

export function loadCachedHiddenSceneIds(): string[] {
  try {
    const raw = window.localStorage.getItem(HIDDEN_SCENES_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((id): id is string => typeof id === 'string' && SAFE_ID_RE.test(id))
      .slice(0, MAX_HIDDEN_SCENES);
  } catch {
    return [];
  }
}

export function saveCachedHiddenSceneIds(ids: string[]): void {
  try {
    window.localStorage.setItem(HIDDEN_SCENES_CACHE_KEY, JSON.stringify(ids.slice(0, MAX_HIDDEN_SCENES)));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchHiddenSceneIdsFromCloud(): Promise<string[]> {
  const path = 'appConfig/gallery';
  try {
    const snap = await getDoc(doc(db, 'appConfig', 'gallery'));
    if (!snap.exists()) return [];
    const data = snap.data();
    if (!Array.isArray(data.hiddenSceneIds)) return [];
    const clean = Array.from(
      new Set(
        data.hiddenSceneIds
          .filter((id): id is string => typeof id === 'string' && SAFE_ID_RE.test(id) && id.length <= 64)
          .slice(0, MAX_HIDDEN_SCENES)
      )
    );
    saveCachedHiddenSceneIds(clean);
    return clean;
  } catch (error) {
    console.warn('Could not fetch hidden scene config:', path, error);
    return loadCachedHiddenSceneIds();
  }
}

export async function saveHiddenSceneIdsToCloud(
  user: User,
  rawIds: string[]
): Promise<boolean> {
  if (!isAdminUser(user)) return false;
  const cleanIds = Array.from(
    new Set(
      rawIds
        .filter((id) => typeof id === 'string' && SAFE_ID_RE.test(id) && id.length <= 64)
        .slice(0, MAX_HIDDEN_SCENES)
    )
  );
  const path = 'appConfig/gallery';
  const ref = doc(db, 'appConfig', 'gallery');
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        hiddenSceneIds: cleanIds,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        hiddenSceneIds: cleanIds,
        updatedAt: serverTimestamp(),
      });
    }
    saveCachedHiddenSceneIds(cleanIds);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return false;
  }
}
