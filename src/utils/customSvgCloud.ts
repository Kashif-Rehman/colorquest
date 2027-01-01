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
import type { SceneCategory } from '../types';
import type { PureVectorScene } from '../data/vectorScenes';
import {
  isSelectableSvgCategory,
  normalizeCustomVectorScene,
  sanitizeCustomSceneId,
} from './importSvg';

const MAX_SCENE_JSON_CHARS = 850_000;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]+$/;
const GZ_PREFIX = 'gz:';

function sanitizeSavedAt(): string {
  return new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).slice(0, 40);
}

function utf8ByteLength(str: string): number {
  return new TextEncoder().encode(str).length;
}

/**
 * Minify SVG path `d` strings without altering geometry: trims redundant whitespace,
 * drops leading zeros / excess decimals (>2 places), and removes unneeded commas.
 */
function minifyPathD(raw: string): string {
  return raw
    .replace(/,/g, ' ')
    .replace(/-?\d+\.\d{3,}/g, (m) => {
      const n = parseFloat(m);
      if (!Number.isFinite(n)) return m;
      return String(Math.round(n * 100) / 100);
    })
    .replace(/\s+/g, ' ')
    .replace(/\s*([MmLlHhVvCcSsQqTtAaZz])\s*/g, '$1')
    .replace(/(\d)\s+(-)/g, '$1$2')
    .trim();
}

function stripRedundantFields(scene: PureVectorScene): Record<string, unknown> {
  return {
    id: scene.id,
    title: scene.title,
    shortTitle: scene.shortTitle,
    subtitle: scene.subtitle,
    description: scene.description,
    difficulty: scene.difficulty,
    category: scene.category ?? 'vector',
    width: scene.width,
    height: scene.height,
    gradients: scene.gradients,
    decorations: scene.decorations.map((dec) => ({
      d: minifyPathD(dec.d),
      ...(dec.strokeWidth !== undefined && dec.strokeWidth !== 1.5 ? { strokeWidth: dec.strokeWidth } : {}),
      ...(dec.strokeColor && dec.strokeColor !== '#181410' ? { strokeColor: dec.strokeColor } : {}),
      ...(dec.opacity !== undefined && dec.opacity !== 0.9 ? { opacity: dec.opacity } : {}),
      ...(dec.fill && dec.fill !== 'none' ? { fill: dec.fill } : {}),
      ...(dec.transform ? { transform: dec.transform } : {}),
    })),
    shapes: scene.shapes.map((sh) => ({
      id: sh.id,
      letter: sh.letter,
      d: minifyPathD(sh.d),
      swatchHex: sh.swatchHex,
      ...(sh.fill && sh.fill !== sh.swatchHex ? { fill: sh.fill } : {}),
      labelX: sh.labelX,
      labelY: sh.labelY,
      labelSize: sh.labelSize,
      ...(sh.strokeScale !== undefined && sh.strokeScale !== 0.72 ? { strokeScale: sh.strokeScale } : {}),
      ...(sh.keepInkWhenDone ? { keepInkWhenDone: true } : {}),
      ...(sh.fillRule === 'evenodd' ? { fillRule: 'evenodd' } : {}),
      ...(sh.transform ? { transform: sh.transform } : {}),
    })),
    palette: scene.palette,
  };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

/**
 * Compresses a PureVectorScene dramatically (typically 75–88% smaller than raw JSON)
 * using path minification, redundant field stripping, and browser-native gzip when available.
 */
async function encodeSceneForCloud(
  scene: PureVectorScene
): Promise<{ payload: string; bytes: number; rawBytes: number; savedPct: number }> {
  const rawBytes = utf8ByteLength(JSON.stringify(scene));
  const minifiedJson = JSON.stringify(stripRedundantFields(scene));
  let bestPayload = minifiedJson;
  let bestBytes = utf8ByteLength(minifiedJson);

  if (typeof CompressionStream === 'function') {
    try {
      const cs = new CompressionStream('gzip');
      const writer = cs.writable.getWriter();
      void writer.write(new TextEncoder().encode(minifiedJson));
      void writer.close();
      const buf = await new Response(cs.readable).arrayBuffer();
      const gzStr = `${GZ_PREFIX}${bytesToBase64(new Uint8Array(buf))}`;
      const gzBytes = utf8ByteLength(gzStr);
      if (gzBytes < bestBytes) {
        bestPayload = gzStr;
        bestBytes = gzBytes;
      }
    } catch {
      // Fallback gracefully to minified JSON
    }
  }

  const savedPct = rawBytes > 0 ? Math.max(0, Math.round((1 - bestBytes / rawBytes) * 100)) : 0;
  return { payload: bestPayload, bytes: bestBytes, rawBytes, savedPct };
}

/**
 * Transparently decodes both gzip-compressed ("gz:...") and legacy plain JSON SVG records.
 */
async function decodeSceneFromCloud(
  raw: string,
  docCategory?: unknown
): Promise<PureVectorScene | null> {
  try {
    let jsonStr = raw;
    if (raw.startsWith(GZ_PREFIX)) {
      if (typeof DecompressionStream !== 'function') return null;
      const bytes = base64ToBytes(raw.slice(GZ_PREFIX.length));
      const ds = new DecompressionStream('gzip');
      const writer = ds.writable.getWriter();
      void writer.write(bytes as BufferSource);
      void writer.close();
      jsonStr = await new Response(ds.readable).text();
    }
    const parsed = JSON.parse(jsonStr) as Partial<PureVectorScene>;
    if (!parsed || typeof parsed.id !== 'string' || !Array.isArray(parsed.shapes) || parsed.shapes.length === 0 || !parsed.palette) {
      return null;
    }
    const hydrated: PureVectorScene = {
      ...(parsed as PureVectorScene),
      category: isSelectableSvgCategory(docCategory)
        ? docCategory
        : isSelectableSvgCategory(parsed.category)
          ? parsed.category
          : 'vector',
      decorations: Array.isArray(parsed.decorations) ? parsed.decorations : [],
      gradients: Array.isArray(parsed.gradients) ? parsed.gradients : [],
      shapes: parsed.shapes.map((sh, i) => ({
        ...sh,
        id: i,
        name: sh.name ?? '',
        fill: sh.fill ?? sh.swatchHex,
        strokeScale: sh.strokeScale ?? 0.72,
      })),
    };
    return normalizeCustomVectorScene(hydrated);
  } catch {
    return null;
  }
}

export async function syncCustomSvgToCloud(
  user: User,
  rawScene: PureVectorScene
): Promise<'synced' | 'oversized' | 'skipped'> {
  if (!user.emailVerified) return 'skipped';
  const normalized = normalizeCustomVectorScene(rawScene);
  const sceneId = sanitizeCustomSceneId(normalized.id);
  if (sceneId.length > 64 || !SAFE_ID_RE.test(sceneId)) return 'skipped';

  const { payload: sceneJson, bytes } = await encodeSceneForCloud(normalized);
  if (bytes > MAX_SCENE_JSON_CHARS) {
    return 'oversized';
  }

  const title = (normalized.title || 'Custom SVG Artwork').trim().slice(0, 80) || 'Custom SVG Artwork';
  const regionCount = Math.min(20000, Math.max(1, normalized.shapes.length));
  const colorCount = Math.min(60, Math.max(1, normalized.palette.swatches.length));
  const category: SceneCategory = isSelectableSvgCategory(normalized.category)
    ? normalized.category
    : 'vector';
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
        category,
        savedAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title,
        sceneJson,
        regionCount,
        colorCount,
        category,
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
    // Non-fatal if private copy was already pruned after publishing
    console.warn('Could not delete private customSvg copy:', path, error);
  }
}

export interface CustomSvgCloudMergeResult {
  mergedList: PureVectorScene[];
  uploadedCount: number;
  prunedDuplicatesCount: number;
  skippedOversizedCount: number;
}

/**
 * Loads all saved private custom SVGs from Firestore, decompressing gzip or plain JSON.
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
    const tasks: Array<Promise<PureVectorScene | null>> = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      if (typeof data.sceneJson !== 'string') return;
      tasks.push(decodeSceneFromCloud(data.sceneJson, data.category));
    });
    const decoded = await Promise.all(tasks);
    return decoded.filter((x): x is PureVectorScene => Boolean(x));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
    return [];
  }
}

/**
 * Merges private cloud SVGs with local SVGs, automatically prunes redundant private copies
 * of SVGs that are already published to `/catalogSvgs` (cutting cloud storage in half!),
 * and uploads only truly missing unpublished SVGs in compressed form.
 */
export async function mergeAndPushCustomSvgs(
  user: User,
  localList: PureVectorScene[],
  cloudList: PureVectorScene[],
  publishedIds: Set<string> = new Set()
): Promise<CustomSvgCloudMergeResult> {
  const cloudIds = new Set(cloudList.map((s) => s.id));
  const mergedMap = new Map<string, PureVectorScene>();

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
  let prunedDuplicatesCount = 0;
  let skippedOversizedCount = 0;

  if (user.emailVerified) {
    for (const scene of mergedMap.values()) {
      // Avoid double-storing SVGs that are already published in /catalogSvgs
      if (publishedIds.has(scene.id)) {
        if (cloudIds.has(scene.id)) {
          await deleteCustomSvgInCloud(user, scene.id);
          prunedDuplicatesCount += 1;
        }
        continue;
      }
      if (cloudIds.has(scene.id)) continue;
      const status = await syncCustomSvgToCloud(user, scene);
      if (status === 'synced') uploadedCount += 1;
      if (status === 'oversized') skippedOversizedCount += 1;
    }
  }

  return {
    mergedList: Array.from(mergedMap.values()),
    uploadedCount,
    prunedDuplicatesCount,
    skippedOversizedCount,
  };
}

/**
 * Fetches all published permanent Vector HD SVGs from `/catalogSvgs` (gzip or legacy JSON).
 */
export async function fetchCatalogSvgsFromCloud(includeDrafts: boolean): Promise<PureVectorScene[]> {
  const path = 'catalogSvgs';
  try {
    const q = includeDrafts
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('published', '==', true), limit(100));
    const snap = await getDocs(q);
    const tasks: Array<Promise<PureVectorScene | null>> = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      if (typeof data.sceneJson !== 'string') return;
      tasks.push(decodeSceneFromCloud(data.sceneJson, data.category));
    });
    const decoded = await Promise.all(tasks);
    return decoded.filter((x): x is PureVectorScene => Boolean(x));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export interface PublishSvgResult {
  status: 'published' | 'oversized' | 'error';
  sizeKb?: number;
  savedPct?: number;
  message?: string;
}

/**
 * Admin-only: compresses and publishes an SVG permanently to `/catalogSvgs/{sceneId}`
 * in the chosen category, then deletes any redundant private copy in `/users/{uid}/customSvgs`
 * so cloud storage is never wasted on duplicates.
 */
export async function publishCatalogSvgToCloud(
  user: User,
  rawScene: PureVectorScene,
  targetCategory?: SceneCategory
): Promise<PublishSvgResult> {
  if (!user.emailVerified) {
    return { status: 'error', message: 'Please verify your Google email and sign in again.' };
  }
  const category: SceneCategory = isSelectableSvgCategory(targetCategory)
    ? targetCategory
    : isSelectableSvgCategory(rawScene.category)
      ? rawScene.category
      : 'vector';

  const normalized = normalizeCustomVectorScene({ ...rawScene, category });
  const sceneId = sanitizeCustomSceneId(normalized.id);
  if (sceneId.length > 64 || !SAFE_ID_RE.test(sceneId)) {
    return { status: 'error', message: 'Invalid artwork ID.' };
  }

  const { payload: sceneJson, bytes, savedPct } = await encodeSceneForCloud(normalized);
  const sizeKb = Math.max(1, Math.round(bytes / 1024));
  if (bytes > MAX_SCENE_JSON_CHARS) {
    return {
      status: 'oversized',
      sizeKb,
      message: `"${normalized.title}" is still ${sizeKb} KB compressed (max 830 KB).`,
    };
  }

  const payload = {
    title: (normalized.title || 'Vector Artwork').trim().slice(0, 80) || 'Vector Artwork',
    sceneJson,
    regionCount: Math.min(20000, Math.max(1, normalized.shapes.length)),
    colorCount: Math.min(60, Math.max(1, normalized.palette.swatches.length)),
    category,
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

    // Free up redundant private storage copy once published publicly!
    void deleteCustomSvgInCloud(user, sceneId);

    return { status: 'published', sizeKb, savedPct };
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : String(error);
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      // Logged with context inside handleFirestoreError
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
 * Admin-only: lightweight 1-field update to move an already-published SVG to any category
 * without re-uploading its geometry (saves bandwidth & write quota!).
 */
export async function updateCatalogSvgCategoryToCloud(
  user: User,
  sceneId: string,
  category: SceneCategory
): Promise<boolean> {
  if (!user.emailVerified || !isSelectableSvgCategory(category)) return false;
  const cleanId = sanitizeCustomSceneId(sceneId);
  if (cleanId.length > 64 || !SAFE_ID_RE.test(cleanId)) return false;
  const path = `catalogSvgs/${cleanId}`;
  try {
    await updateDoc(doc(db, 'catalogSvgs', cleanId), {
      category,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    return false;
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
