/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  AppView,
  CatalogSceneDoc,
  DailyTaskDoc,
  PaletteId,
  PersistedStudioState,
  SceneCategory,
  SceneId,
  StudioPreferences,
} from './types';
import { getPaletteById } from './data/palettes';
import {
  MAP_DESIGN_IDS,
  computeCategoryUnlockMap,
  getAllPlayableScenes,
  getAllScenes,
  getResolvedSceneStats,
  getSceneById,
  setCustomVectorScenes,
  setDynamicCloudScenes,
} from './data/scenes';
import { registerCustomVectorScenes } from './data/vectorScenes';
import {
  exportCustomSvgsBackupJson,
  getSvgCategoryLabel,
  loadImportedVectorScenes,
  parseSvgToPureVectorScene,
  saveImportedVectorScenes,
  vectorSceneToSceneDef,
} from './utils/importSvg';
import {
  deleteCustomSvgInCloud,
  fetchCatalogSvgsFromCloud,
  loadCustomSvgsFromCloud,
  mergeAndPushCustomSvgs,
  publishCatalogSvgToCloud,
  syncCustomSvgToCloud,
  unpublishCatalogSvgFromCloud,
  updateCatalogSvgCategoryToCloud,
} from './utils/customSvgCloud';
import { evaluateBadges } from './data/badges';
import {
  catalogDocToSceneDef,
  fetchCatalogScenesFromCloud,
  fetchDailyTasksFromCloud,
  fetchHiddenSceneIdsFromCloud,
  isAdminUser,
  loadCachedHiddenSceneIds,
  saveCachedHiddenSceneIds,
  saveHiddenSceneIdsToCloud,
} from './utils/catalogCloud';
import {
  getCurrentDailyDayNumber,
  getOrInitDailyStartDateKey,
  getTodayDateKey,
  resolveDailySchedule,
} from './data/dailySchedule';
import {
  createBlankState,
  formatClockTime,
  loadStudioState,
  saveStudioState,
} from './utils/storage';
import { auth, googleProvider } from './firebase';
import {
  clearAllScenesInCloud,
  deleteSceneInCloud,
  loadAndMergeCloudState,
  syncProfileToCloud,
  syncSceneToCloud,
} from './utils/cloudSync';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineBanner } from './components/OfflineBanner';
import { LogoSplashScreen } from './components/LogoSplashScreen';
import { HelpModal } from './components/HelpModal';
import { ExitSessionModal } from './components/ExitSessionModal';
import { SessionClosedScreen } from './components/SessionClosedScreen';
import { AppFooter } from './components/AppFooter';
import { AppToast } from './components/AppToast';
import { CloudSyncStatus } from './components/GoogleAccountButton';
import { StudioHeader } from './components/StudioHeader';
import { PaintingStudioView } from './components/PaintingStudioView';
import { ThemeGalleryView } from './components/ThemeGalleryView';
import { AdventureMapView } from './components/AdventureMapView';
import { MapDesignsView } from './components/MapDesignsView';
import { DailyChallengeView } from './components/DailyChallengeView';
import { MyArtworksView } from './components/MyArtworksView';
import { BadgesView } from './components/BadgesView';
import { SettingsView } from './components/SettingsView';
import { AdminStudioView } from './components/AdminStudioView';

function formatShortDate(): string {
  return new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function StudioApp() {
  const [state, setState] = useState<PersistedStudioState>(() => loadStudioState());
  const [activeView, setActiveView] = useState<AppView>('gallery');
  const [returnView, setReturnView] = useState<AppView>('gallery');

  // Firebase Auth & Google Cloud Sync state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('idle');

  // Dynamic cloud catalog: daily tasks + admin-published maps
  const [dailyTasks, setDailyTasks] = useState<DailyTaskDoc[]>([]);
  const [catalogScenes, setCatalogScenes] = useState<CatalogSceneDoc[]>([]);
  const [catalogVersion, setCatalogVersion] = useState(0);
  const customSvgsRef = useRef<ReturnType<typeof loadImportedVectorScenes>>([]);
  const publishedSvgsRef = useRef<ReturnType<typeof loadImportedVectorScenes>>([]);
  const [publishedSvgIds, setPublishedSvgIds] = useState<string[]>([]);
  const [publishingSvgIds, setPublishingSvgIds] = useState<string[]>([]);
  const [hiddenSceneIds, setHiddenSceneIds] = useState<string[]>(() => loadCachedHiddenSceneIds());
  const hiddenSceneIdsRef = useRef<string[]>(hiddenSceneIds);
  useEffect(() => {
    hiddenSceneIdsRef.current = hiddenSceneIds;
  }, [hiddenSceneIds]);

  const rebuildVectorRegistry = useCallback(() => {
    const pubIds = new Set(publishedSvgsRef.current.map((s) => s.id));
    const seen = new Set<string>();
    const combined: ReturnType<typeof loadImportedVectorScenes> = [];
    for (const s of [...publishedSvgsRef.current, ...customSvgsRef.current]) {
      if (!seen.has(s.id)) {
        seen.add(s.id);
        combined.push(s);
      }
    }
    registerCustomVectorScenes(combined);
    const defs = combined.map((vs, idx) => vectorSceneToSceneDef(vs, idx, pubIds.has(vs.id)));
    const counts = Object.fromEntries(combined.map((vs) => [vs.id, vs.shapes.length]));
    setCustomVectorScenes(defs, counts);
    setPublishedSvgIds(Array.from(pubIds));
    setCatalogVersion((v) => v + 1);
  }, []);

  const syncCustomSvgsRegistry = useCallback(
    (list: ReturnType<typeof loadImportedVectorScenes>) => {
      customSvgsRef.current = list;
      rebuildVectorRegistry();
    },
    [rebuildVectorRegistry]
  );

  useEffect(() => {
    const saved = loadImportedVectorScenes();
    if (saved.length > 0) syncCustomSvgsRegistry(saved);
  }, [syncCustomSvgsRegistry]);

  // App lifecycle states: logo splash, guide, exit modal, closed farewell
  const [showSplash, setShowSplash] = useState(true);
  const [showHelp, setShowHelp] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);
  const [sessionClosed, setSessionClosed] = useState(false);
  const [sessionRegionsPainted, setSessionRegionsPainted] = useState(0);
  const [lastSavedLabel, setLastSavedLabel] = useState(() => `Saved ${formatClockTime(new Date())}`);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const stateRef = useRef(state);
  const userRef = useRef<User | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const profileSyncTimerRef = useRef<number | null>(null);
  const sceneSyncTimersRef = useRef<Map<SceneId, number>>(new Map());
  const hasMergedForUidRef = useRef<string | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2800);
  }, []);

  const handleImportSvgFiles = useCallback(
    async (files: FileList | File[]) => {
      if (!isAdminUser(userRef.current)) {
        showToast('Only the studio admin can import SVGs');
        return;
      }
      const fileArr = Array.from(files);
      if (fileArr.length === 0) return;
      const added: ReturnType<typeof loadImportedVectorScenes> = [];
      let lastError: string | null = null;
      for (const file of fileArr) {
        try {
          const text = await file.text();
          const parsed = parseSvgToPureVectorScene(text, file.name);
          added.push(parsed);
        } catch (err) {
          lastError = err instanceof Error ? err.message : 'Could not import SVG file.';
        }
      }
      if (added.length > 0) {
        const next = [...added, ...customSvgsRef.current];
        const savedOk = saveImportedVectorScenes(next);
        syncCustomSvgsRegistry(next);

        let cloudNote = '';
        const currentUser = userRef.current;
        if (currentUser?.emailVerified && hasMergedForUidRef.current) {
          let syncedCloud = 0;
          let oversized = 0;
          for (const scene of added) {
            try {
              const status = await syncCustomSvgToCloud(currentUser, scene);
              if (status === 'synced') syncedCloud += 1;
              if (status === 'oversized') oversized += 1;
            } catch (err) {
              console.error('Custom SVG cloud save failed:', err);
            }
          }
          if (syncedCloud > 0 && oversized === 0) {
            cloudNote = ' · saved to cloud';
          } else if (oversized > 0) {
            cloudNote = ' · too large for cloud (kept locally)';
          }
        }

        if (!savedOk && !cloudNote.includes('saved to cloud')) {
          showToast('Imported for this session (browser storage is full)');
        } else if (added.length === 1) {
          showToast(
            `Imported "${added[0].title}" (${added[0].shapes.length} regions, ${added[0].palette.swatches.length} colors)${cloudNote}`
          );
        } else {
          showToast(`Imported ${added.length} SVG artworks${cloudNote}`);
        }
      } else if (lastError) {
        showToast(lastError);
      }
    },
    [showToast, syncCustomSvgsRegistry]
  );

  const handleDeleteCustomSvg = useCallback(
    (sceneId: SceneId) => {
      if (!isAdminUser(userRef.current)) return;
      const next = customSvgsRef.current.filter((vs) => vs.id !== sceneId);
      saveImportedVectorScenes(next);
      syncCustomSvgsRegistry(next);
      const currentUser = userRef.current;
      if (currentUser?.emailVerified && hasMergedForUidRef.current) {
        void deleteCustomSvgInCloud(currentUser, sceneId).catch((err) => {
          console.error('Custom SVG cloud delete failed:', err);
        });
      }
      showToast('Removed imported SVG');
    },
    [showToast, syncCustomSvgsRegistry]
  );

  const handleExportCustomSvgs = useCallback(() => {
    if (!isAdminUser(userRef.current)) return;
    const list = customSvgsRef.current;
    if (list.length === 0) {
      showToast('No imported SVGs to export yet');
      return;
    }
    exportCustomSvgsBackupJson(list);
    showToast(`Exported ${list.length} SVG backup file`);
  }, [showToast]);

  const handlePublishSvgToGame = useCallback(
    async (sceneId: SceneId, targetCategory?: SceneCategory) => {
      const currentUser = userRef.current;
      if (!isAdminUser(currentUser) || !currentUser) {
        showToast('Sign in as studio admin (iaamfirst@gmail.com) to publish');
        return;
      }
      const target =
        customSvgsRef.current.find((vs) => vs.id === sceneId) ??
        publishedSvgsRef.current.find((vs) => vs.id === sceneId);
      if (!target) {
        showToast('Could not locate SVG artwork to publish');
        return;
      }
      const chosenCategory = targetCategory ?? target.category ?? 'vector';
      const updatedTarget = { ...target, category: chosenCategory };
      setPublishingSvgIds((prev) => (prev.includes(sceneId) ? prev : [...prev, sceneId]));
      try {
        const res = await publishCatalogSvgToCloud(currentUser, updatedTarget, chosenCategory);
        if (res.status === 'published') {
          if (publishedSvgsRef.current.some((s) => s.id === target.id)) {
            publishedSvgsRef.current = publishedSvgsRef.current.map((s) =>
              s.id === target.id ? updatedTarget : s
            );
          } else {
            publishedSvgsRef.current = [updatedTarget, ...publishedSvgsRef.current];
          }
          if (customSvgsRef.current.some((s) => s.id === target.id)) {
            const nextCustom = customSvgsRef.current.map((s) =>
              s.id === target.id ? updatedTarget : s
            );
            customSvgsRef.current = nextCustom;
            saveImportedVectorScenes(nextCustom);
          }
          rebuildVectorRegistry();
          const sizeNote =
            res.sizeKb && res.savedPct && res.savedPct > 0
              ? ` · ${res.sizeKb} KB (${res.savedPct}% smaller)`
              : res.sizeKb
                ? ` · ${res.sizeKb} KB`
                : '';
          showToast(
            `Published "${target.title}" to ${getSvgCategoryLabel(chosenCategory)}${sizeNote}`
          );
        } else {
          showToast(res.message ?? 'Could not publish SVG right now');
        }
      } catch (err) {
        console.error('Publish SVG failed:', err);
        showToast(err instanceof Error ? err.message.slice(0, 120) : 'Could not publish SVG');
      } finally {
        setPublishingSvgIds((prev) => prev.filter((id) => id !== sceneId));
      }
    },
    [rebuildVectorRegistry, showToast]
  );

  const handlePublishAllSvgsToGame = useCallback(async () => {
    const currentUser = userRef.current;
    if (!isAdminUser(currentUser) || !currentUser) {
      showToast('Sign in as studio admin (iaamfirst@gmail.com) to publish');
      return;
    }
    const pubIds = new Set(publishedSvgsRef.current.map((s) => s.id));
    const pending = customSvgsRef.current.filter((s) => !pubIds.has(s.id));
    if (pending.length === 0) {
      showToast('All imported SVGs are already permanent in the game');
      return;
    }
    const pendingIds = pending.map((s) => s.id);
    setPublishingSvgIds((prev) => Array.from(new Set([...prev, ...pendingIds])));
    let publishedCount = 0;
    let oversizedCount = 0;
    let totalKb = 0;
    let lastErrorMsg: string | null = null;
    const newlyPublished: typeof pending = [];
    try {
      for (const scene of pending) {
        try {
          const res = await publishCatalogSvgToCloud(currentUser, scene, scene.category ?? 'vector');
          if (res.status === 'published') {
            publishedCount += 1;
            totalKb += res.sizeKb ?? 0;
            newlyPublished.push(scene);
          } else if (res.status === 'oversized') {
            oversizedCount += 1;
            lastErrorMsg = res.message ?? null;
          } else {
            lastErrorMsg = res.message ?? 'Publish failed';
          }
        } catch (err) {
          console.error('Batch publish SVG failed:', err);
          lastErrorMsg = err instanceof Error ? err.message.slice(0, 120) : 'Publish failed';
        }
      }
      if (newlyPublished.length > 0) {
        publishedSvgsRef.current = [...newlyPublished, ...publishedSvgsRef.current];
        rebuildVectorRegistry();
      }
      if (publishedCount > 0 && oversizedCount === 0 && !lastErrorMsg) {
        const sizeNote = totalKb > 0 ? ` (${totalKb} KB total compressed)` : '';
        showToast(`Published ${publishedCount} SVGs permanently${sizeNote}`);
      } else if (publishedCount > 0) {
        showToast(
          `Published ${publishedCount}/${pending.length} SVGs${lastErrorMsg ? ` · ${lastErrorMsg}` : ''}`
        );
      } else {
        showToast(lastErrorMsg ?? 'Could not publish SVGs right now');
      }
    } finally {
      setPublishingSvgIds((prev) => prev.filter((id) => !pendingIds.includes(id)));
    }
  }, [rebuildVectorRegistry, showToast]);

  const handleChangeSvgCategory = useCallback(
    async (sceneId: SceneId, category: SceneCategory) => {
      const currentUser = userRef.current;
      if (!isAdminUser(currentUser) || !currentUser) return;

      const label = getSvgCategoryLabel(category);
      const customIdx = customSvgsRef.current.findIndex((s) => s.id === sceneId);
      const pubIdx = publishedSvgsRef.current.findIndex((s) => s.id === sceneId);
      const prevPubCategory = pubIdx >= 0 ? publishedSvgsRef.current[pubIdx].category : undefined;
      const title =
        (pubIdx >= 0 ? publishedSvgsRef.current[pubIdx].title : undefined) ??
        (customIdx >= 0 ? customSvgsRef.current[customIdx].title : 'SVG artwork');

      if (customIdx >= 0) {
        const nextCustom = customSvgsRef.current.map((s) =>
          s.id === sceneId ? { ...s, category } : s
        );
        customSvgsRef.current = nextCustom;
        saveImportedVectorScenes(nextCustom);
      }

      if (pubIdx >= 0) {
        publishedSvgsRef.current = publishedSvgsRef.current.map((s) =>
          s.id === sceneId ? { ...s, category } : s
        );
        rebuildVectorRegistry();
        try {
          const ok = await updateCatalogSvgCategoryToCloud(currentUser, sceneId, category);
          if (ok) {
            showToast(`Moved "${title}" to ${label}`);
          } else {
            publishedSvgsRef.current = publishedSvgsRef.current.map((s) =>
              s.id === sceneId ? { ...s, category: prevPubCategory } : s
            );
            rebuildVectorRegistry();
            showToast('Could not update category in cloud');
          }
        } catch (err) {
          console.error('Update SVG category failed:', err);
          publishedSvgsRef.current = publishedSvgsRef.current.map((s) =>
            s.id === sceneId ? { ...s, category: prevPubCategory } : s
          );
          rebuildVectorRegistry();
          showToast('Could not update category in cloud');
        }
      } else if (customIdx >= 0) {
        rebuildVectorRegistry();
        showToast(`Category set to ${label} (will apply on Publish)`);
      }
    },
    [rebuildVectorRegistry, showToast]
  );

  const handleUnpublishSvgFromGame = useCallback(
    async (sceneId: SceneId) => {
      const currentUser = userRef.current;
      if (!isAdminUser(currentUser) || !currentUser) return;
      try {
        await unpublishCatalogSvgFromCloud(currentUser, sceneId);
        publishedSvgsRef.current = publishedSvgsRef.current.filter((s) => s.id !== sceneId);
        rebuildVectorRegistry();
        showToast('Removed from public game catalog');
      } catch (err) {
        console.error('Unpublish SVG failed:', err);
        showToast('Could not remove SVG from catalog');
      }
    },
    [rebuildVectorRegistry, showToast]
  );

  const performCloudMerge = useCallback(
    async (firebaseUser: User, announce: boolean) => {
      setSyncStatus('syncing');
      try {
        // 1. Pull cloud custom SVGs first and register them so progress merging includes them
        let cloudSvgs: ReturnType<typeof loadImportedVectorScenes> = [];
        try {
          cloudSvgs = await loadCustomSvgsFromCloud(firebaseUser);
        } catch (err) {
          console.error('Could not load cloud custom SVGs:', err);
        }
        if (cloudSvgs.length > 0) {
          const seen = new Set<string>();
          const combined: ReturnType<typeof loadImportedVectorScenes> = [];
          for (const item of [...customSvgsRef.current, ...cloudSvgs]) {
            if (!seen.has(item.id)) {
              seen.add(item.id);
              combined.push(item);
            }
          }
          saveImportedVectorScenes(combined);
          syncCustomSvgsRegistry(combined);
        }

        // 2. Merge profile & scene progress (guarantees parent /users/{uid} doc exists before uploading SVGs)
        const { mergedState } = await loadAndMergeCloudState(firebaseUser, stateRef.current);
        stateRef.current = mergedState;
        setState(mergedState);
        saveStudioState(mergedState);

        // 3. Auto-backup unpublished local custom SVGs (compressed) & prune duplicate private copies of already-published SVGs
        let uploadedSvgs = 0;
        let prunedSvgs = 0;
        let oversizedSvgs = 0;
        if (customSvgsRef.current.length > 0 || cloudSvgs.length > 0) {
          try {
            let publishedIds = new Set(publishedSvgsRef.current.map((s) => s.id));
            if (publishedIds.size === 0) {
              try {
                const catalogNow = await fetchCatalogSvgsFromCloud(isAdminUser(firebaseUser));
                if (catalogNow.length > 0) {
                  publishedSvgsRef.current = catalogNow;
                  publishedIds = new Set(catalogNow.map((s) => s.id));
                }
              } catch (catErr) {
                console.warn('Could not preload published SVGs before dedup:', catErr);
              }
            }
            const res = await mergeAndPushCustomSvgs(
              firebaseUser,
              customSvgsRef.current,
              cloudSvgs,
              publishedIds
            );
            uploadedSvgs = res.uploadedCount;
            prunedSvgs = res.prunedDuplicatesCount;
            oversizedSvgs = res.skippedOversizedCount;
            saveImportedVectorScenes(res.mergedList);
            syncCustomSvgsRegistry(res.mergedList);
          } catch (err) {
            console.error('Custom SVG cloud sync failed:', err);
          }
        }

        setSyncStatus('synced');
        setLastSavedLabel(`Synced ${formatClockTime(new Date())}`);
        if (uploadedSvgs > 0) {
          showToast(
            `Saved ${uploadedSvgs} custom ${uploadedSvgs === 1 ? 'SVG' : 'SVGs'} (compressed) to your account`
          );
        } else if (prunedSvgs > 0) {
          showToast(
            `Freed cloud storage by cleaning up ${prunedSvgs} duplicate SVG ${prunedSvgs === 1 ? 'copy' : 'copies'}`
          );
        } else if (oversizedSvgs > 0) {
          showToast(
            `${oversizedSvgs} large ${oversizedSvgs === 1 ? 'SVG was' : 'SVGs were'} kept locally (over 830 KB compressed)`
          );
        } else if (announce) {
          showToast(`Synced with ${firebaseUser.email || 'Google account'}`);
        }
      } catch (err) {
        console.error('Cloud sync failed:', err);
        setSyncStatus('error');
        if (announce) {
          showToast('Cloud sync paused — progress is saved locally');
        }
      }
    },
    [showToast, syncCustomSvgsRegistry]
  );

  const handleToggleHideScene = useCallback(
    async (sceneId: SceneId) => {
      const currentUser = userRef.current;
      if (!isAdminUser(currentUser) || !currentUser) return;
      const prevIds = hiddenSceneIdsRef.current;
      const wasHidden = prevIds.includes(sceneId);
      const nextIds = wasHidden ? prevIds.filter((id) => id !== sceneId) : [...prevIds, sceneId];
      const title = getSceneById(sceneId).title;

      hiddenSceneIdsRef.current = nextIds;
      setHiddenSceneIds(nextIds);
      saveCachedHiddenSceneIds(nextIds);

      try {
        const ok = await saveHiddenSceneIdsToCloud(currentUser, nextIds);
        if (ok) {
          showToast(wasHidden ? `Showing "${title}" to players again` : `Hidden "${title}" from players`);
        } else {
          hiddenSceneIdsRef.current = prevIds;
          setHiddenSceneIds(prevIds);
          saveCachedHiddenSceneIds(prevIds);
          showToast('Could not save visibility change to cloud');
        }
      } catch (err) {
        console.error('Toggle hide scene failed:', err);
        hiddenSceneIdsRef.current = prevIds;
        setHiddenSceneIds(prevIds);
        saveCachedHiddenSceneIds(prevIds);
        showToast('Could not save visibility change to cloud');
      }
    },
    [showToast]
  );

  const refreshCatalog = useCallback(
    async (targetUser?: User | null) => {
      try {
        const includeDrafts = isAdminUser(targetUser ?? userRef.current);
        const [tasks, scenesList, catalogSvgs, hiddenIds] = await Promise.all([
          fetchDailyTasksFromCloud(),
          fetchCatalogScenesFromCloud(includeDrafts),
          fetchCatalogSvgsFromCloud(includeDrafts),
          fetchHiddenSceneIdsFromCloud(),
        ]);
        setDailyTasks(tasks);
        setCatalogScenes(scenesList);
        setDynamicCloudScenes(
          scenesList.filter((s) => s.published || includeDrafts).map(catalogDocToSceneDef)
        );
        hiddenSceneIdsRef.current = hiddenIds;
        setHiddenSceneIds(hiddenIds);
        publishedSvgsRef.current = catalogSvgs;
        rebuildVectorRegistry();
      } catch (err) {
        console.error('Could not load cloud catalog:', err);
      }
    },
    [rebuildVectorRegistry]
  );

  // Load public daily tasks + published cloud maps on startup
  useEffect(() => {
    if (!authReady) return;
    void refreshCatalog(user);
  }, [authReady, user, refreshCatalog]);

  // Listen to Firebase Auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (firebaseUser) {
        if (hasMergedForUidRef.current !== firebaseUser.uid) {
          hasMergedForUidRef.current = firebaseUser.uid;
          void performCloudMerge(firebaseUser, false);
        }
      } else {
        hasMergedForUidRef.current = null;
        setSyncStatus('idle');
      }
    });
    return unsubscribe;
  }, [performCloudMerge]);

  const scheduleProfileSync = useCallback((nextState: PersistedStudioState) => {
    const currentUser = userRef.current;
    if (!currentUser || !hasMergedForUidRef.current) return;
    if (profileSyncTimerRef.current) window.clearTimeout(profileSyncTimerRef.current);
    setSyncStatus('syncing');
    profileSyncTimerRef.current = window.setTimeout(async () => {
      try {
        await syncProfileToCloud(currentUser, nextState);
        setSyncStatus('synced');
        setLastSavedLabel(`Synced ${formatClockTime(new Date())}`);
      } catch (err) {
        console.error('Profile cloud sync failed:', err);
        setSyncStatus('error');
      }
    }, 1200);
  }, []);

  const scheduleSceneSync = useCallback((sceneId: SceneId, nextState: PersistedStudioState) => {
    const currentUser = userRef.current;
    if (!currentUser || !hasMergedForUidRef.current) return;
    const prevTimer = sceneSyncTimersRef.current.get(sceneId);
    if (prevTimer) window.clearTimeout(prevTimer);
    setSyncStatus('syncing');
    const timer = window.setTimeout(async () => {
      sceneSyncTimersRef.current.delete(sceneId);
      try {
        await syncSceneToCloud(currentUser, sceneId, nextState.scenes[sceneId]);
        await syncProfileToCloud(currentUser, nextState);
        setSyncStatus('synced');
        setLastSavedLabel(`Synced ${formatClockTime(new Date())}`);
      } catch (err) {
        console.error('Scene cloud sync failed:', err);
        setSyncStatus('error');
      }
    }, 1200);
    sceneSyncTimersRef.current.set(sceneId, timer);
  }, []);

  const handleSignInGoogle = useCallback(async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        hasMergedForUidRef.current = cred.user.uid;
        await performCloudMerge(cred.user, true);
      }
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      console.error('Google sign-in failed:', err);
      showToast('Could not complete Google sign-in');
    }
  }, [performCloudMerge, showToast]);

  const handleSignOutGoogle = useCallback(async () => {
    try {
      await signOut(auth);
      setSyncStatus('idle');
      showToast('Signed out — local copy kept on this device');
    } catch (err) {
      console.error('Sign out failed:', err);
      showToast('Could not sign out right now');
    }
  }, [showToast]);

  const handleSyncNow = useCallback(async () => {
    if (!userRef.current) return;
    await performCloudMerge(userRef.current, true);
  }, [performCloudMerge]);

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', state.preferences.darkMode);
  }, [state.preferences.darkMode]);

  // Persist changes to localStorage immediately
  useEffect(() => {
    saveStudioState(state);
    if (!userRef.current) {
      setLastSavedLabel(`Saved ${formatClockTime(new Date())}`);
    }
  }, [state]);

  // Flush local save whenever the tab hides or closes
  useEffect(() => {
    const flush = () => {
      saveStudioState(stateRef.current);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const activePalette = useMemo(
    () => getPaletteById(state.activePaletteId),
    [state.activePaletteId]
  );

  const activeScene = useMemo(
    () => getSceneById(state.activeSceneId),
    [state.activeSceneId, catalogVersion]
  );

  const badges = useMemo(() => evaluateBadges(state), [state]);
  const unlockedBadgeCount = badges.filter((b) => b.unlocked).length;

  const hiddenSet = useMemo(() => new Set(hiddenSceneIds), [hiddenSceneIds]);
  const isAdmin = isAdminUser(user);

  const { uncoloredMapsCount, activeScenesCount, completedScenesCount } = useMemo(() => {
    let uncolored = 0;
    MAP_DESIGN_IDS.forEach((id) => {
      if (!isAdmin && hiddenSet.has(id)) return;
      const s = getSceneById(id);
      if (!getResolvedSceneStats(s, state.scenes[id]).isComplete) uncolored += 1;
    });
    let started = 0;
    let completed = 0;
    for (const s of getAllPlayableScenes()) {
      const st = getResolvedSceneStats(s, state.scenes[s.id]);
      if (st.painted > 0 || st.isComplete) started += 1;
      if (st.isComplete) completed += 1;
    }
    return {
      uncoloredMapsCount: uncolored,
      activeScenesCount: started,
      completedScenesCount: completed,
    };
  }, [state.scenes, catalogVersion, hiddenSet, isAdmin]);

  const handleSplashDone = useCallback(() => {
    setShowSplash(false);
  }, []);

  const unlockMap = useMemo(
    () =>
      computeCategoryUnlockMap(
        getAllScenes().filter((s) => !hiddenSet.has(s.id)),
        state.scenes
      ),
    [state.scenes, catalogVersion, hiddenSet]
  );

  const openSceneInStudio = (id: SceneId, opts?: { bypassLock?: boolean }) => {
    if (!isAdmin && hiddenSet.has(id)) {
      showToast('This artwork is currently hidden');
      return;
    }
    const target = getSceneById(id);
    if (!opts?.bypassLock && !(isAdmin && hiddenSet.has(id))) {
      const unlockInfo = unlockMap.get(id);
      if (unlockInfo && !unlockInfo.unlocked) {
        const prevTitle = unlockInfo.lockedBy?.title ?? 'the previous map';
        showToast(`Complete "${prevTitle}" first to unlock "${target.title}"`);
        return;
      }
    }
    if (activeView !== 'studio') {
      setReturnView(activeView);
    }
    setState((prev) => {
      const next: PersistedStudioState = {
        ...prev,
        activeSceneId: id,
        activePaletteId: target.preferredPalette ?? prev.activePaletteId,
      };
      scheduleProfileSync(next);
      return next;
    });
    setActiveView('studio');
  };

  const handleNavigate = (view: AppView, sceneId?: SceneId) => {
    if (view === 'studio' && activeView !== 'studio') {
      setReturnView(activeView);
    }
    if (sceneId) {
      setState((prev) => {
        const next: PersistedStudioState = { ...prev, activeSceneId: sceneId };
        scheduleProfileSync(next);
        return next;
      });
    }
    setActiveView(view);
    if (view !== 'studio') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleUpdateProgress = (
    sceneId: SceneId,
    patch: {
      completedRegionIds: number[];
      totalRegions: number;
      fills: Record<string, string>;
      sampleFilled: boolean;
      brushDataUrl?: string;
    },
    markComplete?: boolean
  ) => {
    const today = formatShortDate();
    const prevCount = stateRef.current.scenes[sceneId]?.completedRegionIds?.length ?? 0;
    const delta = patch.completedRegionIds.length - prevCount;
    if (delta > 0) {
      setSessionRegionsPainted((n) => n + delta);
    }

    setState((prev) => {
      const bumpStreak = markComplete && prev.lastSavedDate !== today;
      const hasWork =
        patch.completedRegionIds.length > 0 ||
        patch.sampleFilled ||
        Boolean(patch.brushDataUrl);
      const startDateKey = getOrInitDailyStartDateKey();
      const todaySchedule = resolveDailySchedule(dailyTasks, startDateKey);
      const dayNumber = getCurrentDailyDayNumber(startDateKey, getTodayDateKey());
      const todayTask =
        todaySchedule.length > 0
          ? todaySchedule[(dayNumber - 1) % todaySchedule.length]
          : undefined;
      const isTodayDaily = Boolean(todayTask && sceneId === todayTask.sceneId);
      const next: PersistedStudioState = {
        ...prev,
        lastSavedDate: markComplete || patch.brushDataUrl ? today : prev.lastSavedDate,
        streakDays: bumpStreak ? prev.streakDays + 1 : prev.streakDays,
        dailyCompleted: isTodayDaily && markComplete ? true : prev.dailyCompleted,
        scenes: {
          ...prev.scenes,
          [sceneId]: {
            fills: patch.fills,
            completedRegionIds: patch.completedRegionIds,
            totalRegions: patch.totalRegions || prev.scenes[sceneId]?.totalRegions,
            sampleFilled: patch.sampleFilled,
            brushDataUrl:
              patch.brushDataUrl !== undefined
                ? patch.brushDataUrl
                : prev.scenes[sceneId]?.brushDataUrl,
            savedAt: hasWork ? today : undefined,
          },
        },
      };
      scheduleSceneSync(sceneId, next);
      return next;
    });
  };

  const handleResetScene = (sceneId: SceneId) => {
    setState((prev) => ({
      ...prev,
      scenes: {
        ...prev.scenes,
        [sceneId]: {
          fills: {},
          completedRegionIds: [],
          sampleFilled: false,
          brushDataUrl: undefined,
        },
      },
    }));
    if (userRef.current) {
      void deleteSceneInCloud(userRef.current, sceneId).catch((err) => {
        console.error('Cloud scene delete failed:', err);
      });
    }
    showToast('Canvas cleared');
  };

  const handleSelectPalette = (id: PaletteId) => {
    setState((prev) => {
      const next: PersistedStudioState = { ...prev, activePaletteId: id };
      scheduleProfileSync(next);
      return next;
    });
  };

  const handleUpdatePreferences = (patch: Partial<StudioPreferences>) => {
    setState((prev) => {
      const next: PersistedStudioState = {
        ...prev,
        preferences: { ...prev.preferences, ...patch },
      };
      scheduleProfileSync(next);
      return next;
    });
  };

  const handleResetAllProgress = () => {
    setState((prev) => {
      const next = createBlankState(prev);
      scheduleProfileSync(next);
      return next;
    });
    setSessionRegionsPainted(0);
    if (userRef.current) {
      void clearAllScenesInCloud(userRef.current).catch((err) => {
        console.error('Cloud clear failed:', err);
      });
    }
    showToast('All studio progress reset');
  };

  const handleConfirmCloseSession = () => {
    saveStudioState(stateRef.current);
    if (userRef.current && hasMergedForUidRef.current) {
      void syncProfileToCloud(userRef.current, stateRef.current).catch(() => {});
    }
    setShowExitModal(false);
    setSessionClosed(true);
  };

  const cloudEmail = user?.email ?? null;

  if (sessionClosed) {
    return (
      <>
        <OfflineBanner />
        <SessionClosedScreen
          sessionRegionsPainted={sessionRegionsPainted}
          completedScenesCount={completedScenesCount}
          streakDays={state.streakDays}
          lastSavedLabel={lastSavedLabel}
          cloudEmail={cloudEmail}
          onReopen={() => setSessionClosed(false)}
          onSignInGoogle={() => void handleSignInGoogle()}
        />
        <AppToast message={toastMessage} />
      </>
    );
  }

  // Dedicated, distraction-free full-screen coloring screen
  if (activeView === 'studio') {
    return (
      <>
        <OfflineBanner />
        <PaintingStudioView
          key={activeScene.id}
          scene={activeScene}
          completedIds={state.scenes[activeScene.id]?.completedRegionIds ?? []}
          sampleFilled={Boolean(state.scenes[activeScene.id]?.sampleFilled)}
          palette={activePalette}
          preferences={state.preferences}
          onSelectScene={(id) => {
            const target = getSceneById(id);
            setState((prev) => {
              const next: PersistedStudioState = {
                ...prev,
                activeSceneId: id,
                activePaletteId: target.preferredPalette ?? prev.activePaletteId,
              };
              scheduleProfileSync(next);
              return next;
            });
          }}
          onSelectPalette={handleSelectPalette}
          onBack={() => setActiveView(returnView === 'studio' ? 'maps' : returnView)}
          onOpenHelp={() => setShowHelp(true)}
          onUpdateProgress={handleUpdateProgress}
        />
        <HelpModal open={showHelp} onClose={() => setShowHelp(false)} />
        <AppToast message={toastMessage} />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-bg text-ink font-body transition-colors duration-200">
      <OfflineBanner />
      <div className="max-w-7xl mx-auto px-3.5 md:px-6 pt-3 md:pt-4 pb-24 flex flex-col gap-3.5 md:gap-5 min-h-screen">
        <StudioHeader
          activeView={activeView}
          onNavigate={handleNavigate}
          streakDays={state.streakDays}
          uncoloredMapsCount={uncoloredMapsCount}
          unlockedBadgeCount={unlockedBadgeCount}
          totalBadgeCount={badges.length}
          user={user}
          authReady={authReady}
          syncStatus={syncStatus}
          onSignIn={() => void handleSignInGoogle()}
          onSignOut={() => void handleSignOutGoogle()}
          onSyncNow={() => void handleSyncNow()}
          onOpenHelp={() => setShowHelp(true)}
          onOpenExit={() => setShowExitModal(true)}
          onStatus={showToast}
        />

        <main className="flex-1">
          {activeView === 'gallery' && (
            <ThemeGalleryView
              state={state}
              onOpenScene={openSceneInStudio}
              onImportSvgFiles={handleImportSvgFiles}
              onDeleteCustomSvg={handleDeleteCustomSvg}
              onExportCustomSvgs={handleExportCustomSvgs}
              isAdmin={isAdmin}
              publishedSvgIds={publishedSvgIds}
              publishingSvgIds={publishingSvgIds}
              onPublishSvg={handlePublishSvgToGame}
              onPublishAllSvgs={handlePublishAllSvgsToGame}
              onUnpublishSvg={handleUnpublishSvgFromGame}
              onChangeSvgCategory={handleChangeSvgCategory}
              hiddenSceneIds={hiddenSceneIds}
              onToggleHideScene={handleToggleHideScene}
            />
          )}

          {activeView === 'adventure' && (
            <AdventureMapView
              state={state}
              onOpenScene={openSceneInStudio}
              hiddenSceneIds={hiddenSceneIds}
              isAdmin={isAdmin}
            />
          )}

          {activeView === 'maps' && (
            <MapDesignsView
              state={state}
              onOpenScene={openSceneInStudio}
              hiddenSceneIds={hiddenSceneIds}
              isAdmin={isAdmin}
            />
          )}

          {activeView === 'challenge' && (
            <DailyChallengeView
              state={state}
              dailyTasks={dailyTasks}
              onStartChallenge={(sceneId, bypassLock) =>
                openSceneInStudio(sceneId, bypassLock ? { bypassLock: true } : undefined)
              }
              onLockedNotice={showToast}
            />
          )}

          {activeView === 'artworks' && (
            <MyArtworksView
              state={state}
              onOpenScene={openSceneInStudio}
              onResetScene={handleResetScene}
            />
          )}

          {activeView === 'badges' && (
            <BadgesView
              badges={badges}
              streakDays={state.streakDays}
              onNavigate={handleNavigate}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              activePaletteId={state.activePaletteId}
              preferences={state.preferences}
              lastSavedLabel={lastSavedLabel}
              user={user}
              authReady={authReady}
              syncStatus={syncStatus}
              onSignIn={() => void handleSignInGoogle()}
              onSignOut={() => void handleSignOutGoogle()}
              onSyncNow={() => void handleSyncNow()}
              onSelectPalette={handleSelectPalette}
              onUpdatePreferences={handleUpdatePreferences}
              onApplyToStudio={() => handleNavigate('studio')}
              onResetAllProgress={handleResetAllProgress}
              onOpenHelp={() => setShowHelp(true)}
              onOpenBadges={() => handleNavigate('badges')}
              onOpenAdmin={() => handleNavigate('admin')}
              onOpenExit={() => setShowExitModal(true)}
              onStatus={showToast}
            />
          )}

          {activeView === 'admin' && (
            <AdminStudioView
              user={user}
              dailyTasks={dailyTasks}
              catalogScenes={catalogScenes}
              onRefreshCatalog={() => refreshCatalog(user)}
              onOpenScene={(id) => openSceneInStudio(id, { bypassLock: true })}
              onStatus={showToast}
              onBack={() => handleNavigate('gallery')}
            />
          )}
        </main>

        <AppFooter
          lastSavedLabel={lastSavedLabel}
          cloudEmail={cloudEmail}
          onOpenHelp={() => setShowHelp(true)}
          onOpenCloudSync={() => handleNavigate('settings')}
          onOpenExit={() => setShowExitModal(true)}
        />
      </div>

      <HelpModal open={showHelp} onClose={() => setShowHelp(false)} />

      <ExitSessionModal
        open={showExitModal}
        sessionRegionsPainted={sessionRegionsPainted}
        activeScenesCount={activeScenesCount}
        completedScenesCount={completedScenesCount}
        streakDays={state.streakDays}
        unlockedBadgeCount={unlockedBadgeCount}
        totalBadgeCount={badges.length}
        lastSavedLabel={lastSavedLabel}
        cloudEmail={cloudEmail}
        onCancel={() => setShowExitModal(false)}
        onSignInGoogle={() => void handleSignInGoogle()}
        onConfirmClose={handleConfirmCloseSession}
      />

      <AppToast message={toastMessage} />

      {showSplash && <LogoSplashScreen onDone={handleSplashDone} />}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StudioApp />
    </ErrorBoundary>
  );
}
