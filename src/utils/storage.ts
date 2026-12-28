import { PersistedStudioState, SceneId } from '../types';
import { DAILY_SCENES } from '../data/dailyScenes';
import { SCENES } from '../data/scenes';

const STORAGE_KEY = 'colorquest_atlas_state_v8';

export function createDefaultState(): PersistedStudioState {
  const scenes = {} as PersistedStudioState['scenes'];
  [...SCENES, ...DAILY_SCENES].forEach((s) => {
    scenes[s.id] = {
      fills: {},
      completedRegionIds: [],
      sampleFilled: false,
    };
  });

  return {
    version: 8,
    activeSceneId: 'map-easy-cove',
    activePaletteId: 'coral-lagoon',
    preferences: {
      alphabetHints: true,
      hideLettersAfterFill: true,
      gentleBrushSound: false,
      darkMode: false,
    },
    streakDays: 1,
    lastSavedDate: 'Today',
    dailyCompleted: false,
    scenes,
  };
}

export function createBlankState(current: PersistedStudioState): PersistedStudioState {
  const scenes = {} as PersistedStudioState['scenes'];
  [...SCENES, ...DAILY_SCENES].forEach((s) => {
    scenes[s.id] = { fills: {}, completedRegionIds: [], sampleFilled: false };
  });
  return {
    ...current,
    activeSceneId: 'map-easy-cove',
    scenes,
    dailyCompleted: false,
    streakDays: 1,
  };
}

export function loadStudioState(): PersistedStudioState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw) as Partial<PersistedStudioState>;
    const fallback = createDefaultState();
    return {
      version: 8,
      activeSceneId:
        parsed.activeSceneId &&
        [...SCENES, ...DAILY_SCENES].some((s) => s.id === parsed.activeSceneId)
          ? parsed.activeSceneId
          : 'map-easy-cove',
      activePaletteId: parsed.activePaletteId ?? fallback.activePaletteId,
      preferences: {
        alphabetHints: parsed.preferences?.alphabetHints ?? fallback.preferences.alphabetHints,
        hideLettersAfterFill:
          parsed.preferences?.hideLettersAfterFill ?? fallback.preferences.hideLettersAfterFill,
        gentleBrushSound:
          parsed.preferences?.gentleBrushSound ?? fallback.preferences.gentleBrushSound,
        darkMode: parsed.preferences?.darkMode ?? fallback.preferences.darkMode,
      },
      streakDays: typeof parsed.streakDays === 'number' ? parsed.streakDays : fallback.streakDays,
      lastSavedDate: parsed.lastSavedDate ?? fallback.lastSavedDate,
      dailyCompleted: Boolean(parsed.dailyCompleted),
      scenes: {
        ...fallback.scenes,
        ...(parsed.scenes ?? {}),
      } as PersistedStudioState['scenes'],
    };
  } catch {
    return createDefaultState();
  }
}

export function saveStudioState(state: PersistedStudioState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    try {
      const strippedScenes = { ...state.scenes };
      (Object.keys(strippedScenes) as SceneId[]).forEach((id) => {
        strippedScenes[id] = {
          fills: strippedScenes[id].fills,
          completedRegionIds: strippedScenes[id].completedRegionIds,
          totalRegions: strippedScenes[id].totalRegions,
          sampleFilled: strippedScenes[id].sampleFilled,
          savedAt: strippedScenes[id].savedAt,
        };
      });
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ ...state, scenes: strippedScenes })
      );
    } catch {
      // Ignore secondary storage quota failure
    }
  }
}

export function exportSvgSceneAsPng(
  svgElement: SVGSVGElement,
  title: string,
  brushCanvas?: HTMLCanvasElement | null
) {
  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(svgElement);
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1440;
    canvas.height = 900;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      URL.revokeObjectURL(url);
      return;
    }
    ctx.fillStyle = '#FAF6EE';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    if (brushCanvas) {
      ctx.drawImage(brushCanvas, 0, 0, canvas.width, canvas.height);
    }
    URL.revokeObjectURL(url);
    const pngUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
    a.click();
  };
  img.src = url;
}

export function formatClockTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
