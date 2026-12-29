export type AppView =
  | 'studio'
  | 'gallery'
  | 'adventure'
  | 'maps'
  | 'artworks'
  | 'challenge'
  | 'badges'
  | 'settings'
  | 'admin';

export type SceneId = string;

export type SceneCategory =
  | 'vector'
  | 'daily'
  | 'adventure'
  | 'map'
  | 'nature'
  | 'food'
  | 'interior'
  | 'culture'
  | 'animals'
  | 'festives'
  | 'space'
  | 'fantasy'
  | 'travel'
  | 'botanical'
  | 'ocean'
  | 'neon'
  | 'architecture';

export type PaintTool = 'bucket' | 'brush' | 'eraser';

export type PaletteId =
  | 'terracotta-teal'
  | 'botanical-meadow'
  | 'festive-lantern'
  | 'nordic-glacier'
  | 'coral-lagoon'
  | 'midnight-aurora'
  | 'spring-pastel';

/**
 * Internal pigment code: legacy 'A'–'Z' map to numbers 1–26 for saved progress
 * compatibility, while extended codes '27'–'60' map directly to 27–60.
 */
export type LetterCode = string;

export interface SwatchDef {
  letter: LetterCode;
  name: string;
  hex: string;
  /** Optional second color for built-in Duo-color swatches on difficult high-path maps */
  secondaryHex?: string;
  darkText: boolean;
}

export interface PaletteDef {
  id: PaletteId;
  name: string;
  subtitle: string;
  previewHexes: string[];
  swatches: SwatchDef[];
}

export interface RegionBase {
  id: string;
  letter: LetterCode;
  name: string;
  labelX: number;
  labelY: number;
  labelSize?: number;
  strokeWidth?: number;
  strokeDasharray?: string;
}

export type SceneRegion =
  | (RegionBase & { kind: 'rect'; x: number; y: number; width: number; height: number; rx?: number })
  | (RegionBase & { kind: 'circle'; cx: number; cy: number; r: number })
  | (RegionBase & { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number })
  | (RegionBase & { kind: 'polygon'; points: string })
  | (RegionBase & { kind: 'path'; d: string });

export interface DecorativeLine {
  kind: 'path' | 'circle' | 'line';
  d?: string;
  cx?: number;
  cy?: number;
  r?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  stroke?: string;
  strokeWidth?: number;
  strokeDasharray?: string;
  opacity?: number;
  fill?: string;
}

export interface ScenePin {
  regionId: string;
  letter: LetterCode;
  name: string;
  /** Normalized horizontal position in percent (0–100) */
  x: number;
  /** Normalized vertical position in percent (0–100) */
  y: number;
}

export interface SceneDef {
  id: SceneId;
  title: string;
  shortTitle: string;
  subtitle: string;
  category: SceneCategory;
  categoryLabel: string;
  letterRange: string;
  viewBox: string;
  previewImage?: string;
  mapDesignImage?: string;
  /** Matching black-ink line-art coloring page rendered directly in the studio */
  lineArtImage?: string;
  /** When true, extract crisp black-ink contours directly from the full-color preview artwork */
  extractInkFromPreview?: boolean;
  /** Optional pure infinite-resolution SVG vector scene identifier (0px blur at 2000%+ zoom) */
  vectorSceneId?: string;
  /** Landmark alphabet pins positioned over the real illustration (0–100%) */
  pins?: ScenePin[];
  mapKind?: 'continents' | 'islands';
  /** Progressive difficulty stage number for maps or adventure chapters (1 = first/easiest) */
  stage?: number;
  /** Story chapter index (1–6) for the Prism Compass Adventure chronicle */
  chapterNumber?: number;
  difficulty?: 'Easy' | 'Medium' | 'Challenging' | 'Hard' | 'Master';
  /** Optional recommended color scheme when first exploring this scene */
  preferredPalette?: PaletteId;
  description: string;
  regions: SceneRegion[];
  decorations: DecorativeLine[];
}

export interface StudioPreferences {
  alphabetHints: boolean;
  hideLettersAfterFill: boolean;
  gentleBrushSound: boolean;
  darkMode: boolean;
}

export type PaintOp =
  | {
      kind: 'fill';
      /** Normalized 0–1 coordinates on the 16:9 canvas */
      nx: number;
      ny: number;
      color: string;
      regionId?: string;
      eraser?: boolean;
    }
  | {
      kind: 'stroke';
      points: [number, number][];
      color: string;
      size: number;
      eraser?: boolean;
    };

export interface SavedSceneState {
  fills: Record<string, string>;
  completedRegionIds?: number[];
  totalRegions?: number;
  brushDataUrl?: string;
  paintOps?: PaintOp[];
  sampleFilled?: boolean;
  savedAt?: string;
}

export interface PersistedStudioState {
  version: number;
  activeSceneId: SceneId;
  activePaletteId: PaletteId;
  preferences: StudioPreferences;
  streakDays: number;
  lastSavedDate: string;
  dailyCompleted: boolean;
  scenes: Record<SceneId, SavedSceneState>;
}

export type BadgeCategory = 'maps' | 'nature' | 'festives' | 'alphabets';

export interface BadgeStatus {
  id: string;
  title: string;
  category: BadgeCategory;
  categoryLabel: string;
  icon: 'explore' | 'map' | 'forest' | 'celebration' | 'waves' | 'spellcheck' | 'paw' | 'award';
  description: string;
  detailDescription: string;
  unlocked: boolean;
  progress: number;
  total: number;
  pct: number;
  earnedDate?: string;
  targetView: AppView;
  targetSceneId?: SceneId;
  ctaLabel: string;
}

export type SceneDifficulty = 'Easy' | 'Medium' | 'Challenging' | 'Hard' | 'Master';

export interface DailyTaskDoc {
  dateKey: string;
  sceneId: SceneId;
  title: string;
  description: string;
  rewardName: string;
  difficulty: SceneDifficulty;
}

export interface CatalogSceneDoc {
  sceneId: SceneId;
  title: string;
  category: SceneCategory;
  difficulty: SceneDifficulty;
  letterRange: string;
  description: string;
  previewImage: string;
  lineArtImage: string;
  extractInkFromPreview: boolean;
  preferredPalette: PaletteId | '';
  published: boolean;
}
