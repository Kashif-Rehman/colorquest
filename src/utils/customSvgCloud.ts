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
import type { PureVectorScene } from '../data/vectorScenes';
import { normalizeCustomVectorScene, sanitizeCustomSceneId } from './importSvg';

const MAX_SCENE_JSON_CHARS = 850_000;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]+$/;

function sanitizeSavedAt(): string {
  return new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).slice(0, 40);
}

export async function syncCustomSvgToCloud(
  user: User,
  rawScene: PureVectorScene
): Promise<'synced' | 'oversized' | 'skipped'> {
  if (!user.emailVerified) return 'skipped';
  const normalized = normalizeCustomVectorScene(rawScene);
  const sceneId = sanitizeCustomSceneId(normalized.id);
  if (sceneId.length > 64 || !SAFE_ID_RE.test(sceneId)) return 'skipped';

  const sceneJson = JSON.stringify(normalized);
  if (sceneJson.length > MAX_SCENE_JSON_CHARS) {
    return 'oversized';
  }

  const title = (normalized.title || 'Custom SVG Artwork').trim().slice(0, 80) || 'Custom SVG Artwork';
  const regionCount = Math.min(20000, Math.max(1, normalized.shapes.length));
  const colorCount = Math.min(60, Math.max(1, normalized.palette.swatches.length));
  const savedAt = sanitizeSavedAt();

  const path = `users/${user.uid}/customSvgs/${sceneId}`;
  const ref = doc(db, 'users', user.uid, 'customSvgs', sceneId);

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        sceneId,
        title,
        sceneJson,
        regionCount,
        colorCount,
        savedAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title,
        sceneJson,
        regionCount,
        colorCount,
        savedAt,
        updatedAt: serverTimestamp(),
      });
    }
    return 'synced';
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return 'skipped';
  }
}

export async function deleteCustomSvgInCloud(user: User, sceneId: string): Promise<void> {
  if (!user.emailVerified) return;
  const cleanId = sanitizeCustomSceneId(sceneId);
  if (cleanId.length > 64 || !SAFE_ID_RE.test(cleanId)) return;
  const path = `users/${user.uid}/customSvgs/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'customSvgs', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CustomSvgCloudMergeResult {
  mergedList: PureVectorScene[];
  uploadedCount: number;
  skippedOversizedCount: number;
}

/**
 * Loads all saved custom SVGs from the user's private Firestore subcollection,
 * merges them with any local browser SVGs (deduped by scene id), normalizes color
 * numbering on every scene, and auto-uploads local SVGs missing from the cloud.
 *
 * NOTE: Caller MUST ensure `/users/{uid}` parent profile doc exists before calling
 * this when uploading new docs.
 */
export async function loadCustomSvgsFromCloud(user: User): Promise<PureVectorScene[]> {
  const colPath = `users/${user.uid}/customSvgs`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'customSvgs'),
      where('ownerId', '==', user.uid),
      limit(50)
    );
    const snap = await getDocs(q);
    const items: PureVectorScene[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      if (typeof data.sceneJson !== 'string') return;
      try {
        const parsed = JSON.parse(data.sceneJson) as PureVectorScene;
        if (parsed && typeof parsed.id === 'string' && Array.isArray(parsed.shapes) && parsed.shapes.length > 0 && parsed.palette) {
          items.push(normalizeCustomVectorScene(parsed));
        }
      } catch {
        // Ignore malformed record
      }
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
    return [];
  }
}

export async function mergeAndPushCustomSvgs(
  user: User,
  localList: PureVectorScene[],
  cloudList: PureVectorScene[]
): Promise<CustomSvgCloudMergeResult> {
  const cloudIds = new Set(cloudList.map((s) => s.id));
  const mergedMap = new Map<string, PureVectorScene>();

  // Keep local ordering first (newest imports stay at front), then add cloud-only SVGs
  for (const s of localList) {
    const norm = normalizeCustomVectorScene(s);
    mergedMap.set(norm.id, norm);
  }
  for (const s of cloudList) {
    if (!mergedMap.has(s.id)) {
      mergedMap.set(s.id, normalizeCustomVectorScene(s));
    }
  }

  let uploadedCount = 0;
  let skippedOversizedCount = 0;

  if (user.emailVerified) {
    for (const scene of mergedMap.values()) {
      if (cloudIds.has(scene.id)) continue;
      const status = await syncCustomSvgToCloud(user, scene);
      if (status === 'synced') uploadedCount += 1;
      if (status === 'oversized') skippedOversizedCount += 1;
    }
  }

  return {
    mergedList: Array.from(mergedMap.values()),
    uploadedCount,
    skippedOversizedCount,
  };
}

/**
 * Fetches all published permanent Vector HD SVGs from the public `/catalogSvgs` collection
 * so every player (signed in or guest) sees them across all devices.
 */
export async function fetchCatalogSvgsFromCloud(includeDrafts: boolean): Promise<PureVectorScene[]> {
  const path = 'catalogSvgs';
  try {
    const q = includeDrafts
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('published', '==', true), limit(100));
    const snap = await getDocs(q);
    const items: PureVectorScene[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      if (typeof data.sceneJson !== 'string') return;
      try {
        const parsed = JSON.parse(data.sceneJson) as PureVectorScene;
        if (
          parsed &&
          typeof parsed.id === 'string' &&
          Array.isArray(parsed.shapes) &&
          parsed.shapes.length > 0 &&
          parsed.palette
        ) {
          items.push(normalizeCustomVectorScene(parsed));
        }
      } catch {
        // Skip malformed document
      }
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export interface PublishSvgResult {
  status: 'published' | 'oversized' | 'error';
  sizeKb?: number;
  message?: string;
}

function utf8ByteLength(str: string): number {
  return new TextEncoder().encode(str).length;
}

function serializeCompactSvg(scene: PureVectorScene): { json: string; bytes: number } {
  const full = JSON.stringify(scene);
  const fullBytes = utf8ByteLength(full);
  if (fullBytes <= MAX_SCENE_JSON_CHARS) {
    return { json: full, bytes: fullBytes };
  }
  // Compact verbose metadata and whitespace when near Firestore's 1 MiB doc limit
  const compacted: PureVectorScene = {
    ...scene,
    shapes: scene.shapes.map((sh) => ({
      ...sh,
      name: '',
      d: sh.d.replace(/\s+/g, ' ').trim(),
    })),
    decorations: scene.decorations.map((dec) => ({
      ...dec,
      d: dec.d.replace(/\s+/g, ' ').trim(),
    })),
  };
  const json = JSON.stringify(compacted);
  return { json, bytes: utf8ByteLength(json) };
}

/**
 * Admin-only: publishes a custom SVG permanently to `/catalogSvgs/{sceneId}`
 * so it becomes a permanent playable Vector HD artwork for every user.
 */
export async function publishCatalogSvgToCloud(
  user: User,
  rawScene: PureVectorScene
): Promise<PublishSvgResult> {
  if (!user.emailVerified) {
    return { status: 'error', message: 'Please verify your Google email and sign in again.' };
  }
  const normalized = normalizeCustomVectorScene(rawScene);
  const sceneId = sanitizeCustomSceneId(normalized.id);
  if (sceneId.length > 64 || !SAFE_ID_RE.test(sceneId)) {
    return { status: 'error', message: 'Invalid artwork ID.' };
  }

  const { json: sceneJson, bytes } = serializeCompactSvg(normalized);
  const sizeKb = Math.round(bytes / 1024);
  if (bytes > MAX_SCENE_JSON_CHARS) {
    return {
      status: 'oversized',
      sizeKb,
      message: `"${normalized.title}" is ${sizeKb} KB (max 830 KB for cloud).`,
    };
  }

  const payload = {
    title: (normalized.title || 'Vector Artwork').trim().slice(0, 80) || 'Vector Artwork',
    sceneJson,
    regionCount: Math.min(20000, Math.max(1, normalized.shapes.length)),
    colorCount: Math.min(60, Math.max(1, normalized.palette.swatches.length)),
    published: true,
    updatedAt: serverTimestamp(),
  };

  const path = `catalogSvgs/${sceneId}`;
  const ref = doc(db, 'catalogSvgs', sceneId);
  try {
    let exists = false;
    try {
      const existing = await getDoc(ref);
      exists = existing.exists();
    } catch (readErr) {
      // If reading a missing doc throws, fall through to create attempt
      console.warn('Could not check existing catalogSvg, attempting create:', readErr);
      exists = false;
    }

    if (!exists) {
      await setDoc(ref, {
        sceneId,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
    return { status: 'published', sizeKb };
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : String(error);
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      // Logged with full context inside handleFirestoreError
    }
    if (rawMsg.toLowerCase().includes('permission')) {
      return {
        status: 'error',
        sizeKb,
        message: 'Permission denied. Please sign out and sign back in with iaamfirst@gmail.com.',
      };
    }
    if (rawMsg.toLowerCase().includes('quota')) {
      return {
        status: 'error',
        sizeKb,
        message: 'Cloud daily quota reached. Please try again tomorrow.',
      };
    }
    return { status: 'error', sizeKb, message: rawMsg.slice(0, 120) || 'Publish failed.' };
  }
}

/**
 * Admin-only: removes a published SVG from `/catalogSvgs/{sceneId}`.
 */
export async function unpublishCatalogSvgFromCloud(user: User, sceneId: string): Promise<void> {
  if (!user.emailVerified) return;
  const cleanId = sanitizeCustomSceneId(sceneId);
  if (cleanId.length > 64 || !SAFE_ID_RE.test(cleanId)) return;
  const path = `catalogSvgs/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'catalogSvgs', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
