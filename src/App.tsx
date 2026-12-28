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
  setDynamicCloudScenes,
} from './data/scenes';
import { evaluateBadges } from './data/badges';
import {
  catalogDocToSceneDef,
  fetchCatalogScenesFromCloud,
  fetchDailyTasksFromCloud,
  isAdminUser,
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

  const performCloudMerge = useCallback(
    async (firebaseUser: User, announce: boolean) => {
      setSyncStatus('syncing');
      try {
        const { mergedState } = await loadAndMergeCloudState(firebaseUser, stateRef.current);
        stateRef.current = mergedState;
        setState(mergedState);
        saveStudioState(mergedState);
        setSyncStatus('synced');
        setLastSavedLabel(`Synced ${formatClockTime(new Date())}`);
        if (announce) {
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
    [showToast]
  );

  const refreshCatalog = useCallback(async (targetUser?: User | null) => {
    try {
      const includeDrafts = isAdminUser(targetUser ?? userRef.current);
      const [tasks, scenesList] = await Promise.all([
        fetchDailyTasksFromCloud(),
        fetchCatalogScenesFromCloud(includeDrafts),
      ]);
      setDailyTasks(tasks);
      setCatalogScenes(scenesList);
      setDynamicCloudScenes(
        scenesList.filter((s) => s.published || includeDrafts).map(catalogDocToSceneDef)
      );
      setCatalogVersion((v) => v + 1);
    } catch (err) {
      console.error('Could not load cloud catalog:', err);
    }
  }, []);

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

  const { uncoloredMapsCount, activeScenesCount, completedScenesCount } = useMemo(() => {
    let uncolored = 0;
    MAP_DESIGN_IDS.forEach((id) => {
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
  }, [state.scenes, catalogVersion]);

  const handleSplashDone = useCallback(() => {
    setShowSplash(false);
  }, []);

  const unlockMap = useMemo(
    () => computeCategoryUnlockMap(getAllScenes(), state.scenes),
    [state.scenes, catalogVersion]
  );

  const openSceneInStudio = (id: SceneId, opts?: { bypassLock?: boolean }) => {
    const target = getSceneById(id);
    if (!opts?.bypassLock) {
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
            <ThemeGalleryView state={state} onOpenScene={openSceneInStudio} />
          )}

          {activeView === 'adventure' && (
            <AdventureMapView state={state} onOpenScene={openSceneInStudio} />
          )}

          {activeView === 'maps' && (
            <MapDesignsView state={state} onOpenScene={openSceneInStudio} />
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
