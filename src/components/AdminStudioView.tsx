import { FormEvent, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CatalogSceneDoc,
  DailyTaskDoc,
  PaletteId,
  SceneCategory,
  SceneDifficulty,
  SceneId,
} from '../types';
import { PALETTES } from '../data/palettes';
import { SCENE_CATEGORIES, getAllScenes, getSceneById } from '../data/scenes';
import {
  addDaysToDateKey,
  build50DaySchedule,
  formatDateKeyLabel,
  getTodayDateKey,
} from '../data/dailySchedule';
import {
  deleteCatalogSceneFromCloud,
  deleteDailyTaskFromCloud,
  isAdminUser,
  saveCatalogSceneToCloud,
  saveDailyTaskToCloud,
  seedDailyTasksBatch,
  slugifySceneId,
} from '../utils/catalogCloud';
import { Icon } from './Icon';
import { PaginationBar } from './PaginationBar';

const TASKS_PAGE_SIZE = 10;
const MAPS_PAGE_SIZE = 8;

interface AdminStudioViewProps {
  user: User | null;
  dailyTasks: DailyTaskDoc[];
  catalogScenes: CatalogSceneDoc[];
  onRefreshCatalog: () => Promise<void>;
  onOpenScene: (id: SceneId) => void;
  onStatus: (msg: string) => void;
  onBack: () => void;
}

const DIFFICULTIES: SceneDifficulty[] = ['Easy', 'Medium', 'Challenging', 'Hard', 'Master'];
const VALID_CATEGORIES = SCENE_CATEGORIES.filter((c) => c.id !== 'all') as {
  id: SceneCategory;
  label: string;
}[];

export function AdminStudioView({
  user,
  dailyTasks,
  catalogScenes,
  onRefreshCatalog,
  onOpenScene,
  onStatus,
  onBack,
}: AdminStudioViewProps) {
  const [tab, setTab] = useState<'tasks' | 'maps'>('tasks');
  const [busy, setBusy] = useState(false);
  const [tasksPage, setTasksPage] = useState(1);
  const [mapsPage, setMapsPage] = useState(1);

  // Daily task form state
  const todayKey = getTodayDateKey();
  const [taskDate, setTaskDate] = useState(todayKey);
  const [taskSceneId, setTaskSceneId] = useState<string>('worldmap');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskReward, setTaskReward] = useState('Golden Compass');
  const [taskDifficulty, setTaskDifficulty] = useState<SceneDifficulty>('Medium');
  const [taskDesc, setTaskDesc] = useState('');

  // Cloud map form state
  const [mapId, setMapId] = useState('');
  const [mapTitle, setMapTitle] = useState('');
  const [mapCategory, setMapCategory] = useState<SceneCategory>('ocean');
  const [mapDifficulty, setMapDifficulty] = useState<SceneDifficulty>('Medium');
  const [mapRange, setMapRange] = useState('1–60');
  const [mapPalette, setMapPalette] = useState<PaletteId | ''>('coral-lagoon');
  const [mapPreview, setMapPreview] = useState('');
  const [mapLineArt, setMapLineArt] = useState('');
  const [mapAutoInk, setMapAutoInk] = useState(true);
  const [mapDesc, setMapDesc] = useState('');
  const [mapPublished, setMapPublished] = useState(true);

  const allScenes = useMemo(() => getAllScenes(), [catalogScenes]);

  const tasksTotalPages = Math.max(1, Math.ceil(dailyTasks.length / TASKS_PAGE_SIZE));
  const safeTasksPage = Math.min(tasksPage, tasksTotalPages);
  const pagedTasks = useMemo(() => {
    const start = (safeTasksPage - 1) * TASKS_PAGE_SIZE;
    return dailyTasks.slice(start, start + TASKS_PAGE_SIZE);
  }, [dailyTasks, safeTasksPage]);

  const mapsTotalPages = Math.max(1, Math.ceil(catalogScenes.length / MAPS_PAGE_SIZE));
  const safeMapsPage = Math.min(mapsPage, mapsTotalPages);
  const pagedMaps = useMemo(() => {
    const start = (safeMapsPage - 1) * MAPS_PAGE_SIZE;
    return catalogScenes.slice(start, start + MAPS_PAGE_SIZE);
  }, [catalogScenes, safeMapsPage]);

  if (!isAdminUser(user) || !user) {
    return (
      <div className="bg-surface-lowest border border-outline-variant rounded-[16px] p-8 text-center flex flex-col items-center gap-3">
        <div className="w-12 h-12 rounded-full bg-surface-low text-primary flex items-center justify-center">
          <Icon name="lock" className="text-[24px]" />
        </div>
        <h1 className="font-headline text-[20px] font-semibold text-ink">
          Admin Access Only
        </h1>
        <p className="text-[14px] text-ink-muted max-w-sm">
          Sign in with your verified admin Google account to manage daily tasks and cloud maps.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="h-10 px-5 rounded-full bg-primary text-on-primary text-[13px] font-semibold"
        >
          Back to Gallery
        </button>
      </div>
    );
  }

  const handleSeed50 = async () => {
    setBusy(true);
    try {
      const schedule = build50DaySchedule(todayKey);
      const count = await seedDailyTasksBatch(user, schedule);
      await onRefreshCatalog();
      onStatus(`Saved ${count} daily tasks (${formatDateKeyLabel(schedule[0].dateKey)} → ${formatDateKeyLabel(schedule[schedule.length - 1].dateKey)})`);
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Could not seed 50-day schedule');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTask = async (e: FormEvent) => {
    e.preventDefault();
    const chosen = getSceneById(taskSceneId);
    setBusy(true);
    try {
      await saveDailyTaskToCloud(user, {
        dateKey: taskDate,
        sceneId: taskSceneId,
        title: taskTitle.trim() || chosen.title,
        description:
          taskDesc.trim() ||
          `Paint ${chosen.title} today to keep your streak alive and claim ${taskReward.trim() || 'Daily Seal'}.`,
        rewardName: taskReward.trim() || 'Golden Compass',
        difficulty: taskDifficulty,
      });
      await onRefreshCatalog();
      onStatus(`Saved task for ${formatDateKeyLabel(taskDate)}`);
      setTaskTitle('');
      setTaskDesc('');
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Could not save daily task');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTask = async (dateKey: string) => {
    setBusy(true);
    try {
      await deleteDailyTaskFromCloud(user, dateKey);
      await onRefreshCatalog();
      onStatus(`Removed task for ${formatDateKeyLabel(dateKey)}`);
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Could not remove task');
    } finally {
      setBusy(false);
    }
  };

  const handleEditTask = (t: DailyTaskDoc) => {
    setTaskDate(t.dateKey);
    setTaskSceneId(t.sceneId);
    setTaskTitle(t.title);
    setTaskReward(t.rewardName);
    setTaskDifficulty(t.difficulty);
    setTaskDesc(t.description);
  };

  const handleSaveMap = async (e: FormEvent) => {
    e.preventDefault();
    if (!mapTitle.trim()) {
      onStatus('Enter a map title first');
      return;
    }
    const cleanId = (mapId.trim() || slugifySceneId(mapTitle)).slice(0, 64);
    setBusy(true);
    try {
      await saveCatalogSceneToCloud(user, {
        sceneId: cleanId,
        title: mapTitle.trim(),
        category: mapCategory,
        difficulty: mapDifficulty,
        letterRange: mapRange.trim() || '1–60',
        description: mapDesc.trim(),
        previewImage: mapPreview.trim(),
        lineArtImage: mapLineArt.trim(),
        extractInkFromPreview: mapAutoInk || !mapLineArt.trim(),
        preferredPalette: mapPalette,
        published: mapPublished,
      });
      await onRefreshCatalog();
      onStatus(mapPublished ? `Published "${mapTitle.trim()}" live` : `Saved draft "${mapTitle.trim()}"`);
      setMapId('');
      setMapTitle('');
      setMapPreview('');
      setMapLineArt('');
      setMapDesc('');
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Could not save cloud map');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePublish = async (sc: CatalogSceneDoc) => {
    setBusy(true);
    try {
      await saveCatalogSceneToCloud(user, { ...sc, published: !sc.published });
      await onRefreshCatalog();
      onStatus(sc.published ? `Hidden "${sc.title}" from users` : `Published "${sc.title}" live`);
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Could not update map status');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteMap = async (sceneId: string) => {
    setBusy(true);
    try {
      await deleteCatalogSceneFromCloud(user, sceneId);
      await onRefreshCatalog();
      onStatus('Cloud map deleted');
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Could not delete map');
    } finally {
      setBusy(false);
    }
  };

  const handleEditMap = (sc: CatalogSceneDoc) => {
    setMapId(sc.sceneId);
    setMapTitle(sc.title);
    setMapCategory(sc.category);
    setMapDifficulty(sc.difficulty);
    setMapRange(sc.letterRange);
    setMapPalette(sc.preferredPalette);
    setMapPreview(sc.previewImage);
    setMapLineArt(sc.lineArtImage);
    setMapAutoInk(sc.extractInkFromPreview);
    setMapDesc(sc.description);
    setMapPublished(sc.published);
  };

  const end50Label = formatDateKeyLabel(addDaysToDateKey(todayKey, 49));

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <section className="flex flex-wrap items-center justify-between gap-3 bg-surface-lowest border border-outline-variant rounded-[16px] p-5 studio-shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-[12px] bg-primary text-on-primary flex items-center justify-center shrink-0">
            <Icon name="admin_panel_settings" className="text-[22px]" />
          </div>
          <div>
            <h1 className="font-headline text-[22px] font-semibold text-ink leading-tight">
              Admin Studio
            </h1>
            <p className="text-[12.5px] text-ink-muted">
              Publish daily tasks &amp; new maps instantly — no app update needed
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-surface rounded-full border border-outline-variant">
          <button
            type="button"
            onClick={() => setTab('tasks')}
            className={`px-4 py-1.5 rounded-full text-[13px] font-semibold transition-colors ${
              tab === 'tasks' ? 'bg-primary text-on-primary' : 'text-ink-muted hover:text-ink'
            }`}
          >
            Daily Tasks ({dailyTasks.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('maps')}
            className={`px-4 py-1.5 rounded-full text-[13px] font-semibold transition-colors ${
              tab === 'maps' ? 'bg-primary text-on-primary' : 'text-ink-muted hover:text-ink'
            }`}
          >
            Cloud Maps ({catalogScenes.length})
          </button>
        </div>
      </section>

      {tab === 'tasks' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Seed 50 days + Custom Task Form */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div className="bg-secondary-container/50 border border-secondary/35 rounded-[16px] p-5 flex flex-col gap-3">
              <div>
                <h2 className="font-headline text-[18px] font-semibold text-ink">
                  Load Next 50 Days
                </h2>
                <p className="text-[13px] text-ink-muted">
                  One click fills your Firebase database with 50 rotating tasks ({formatDateKeyLabel(todayKey)} → {end50Label}) mixing all 14 categories.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSeed50()}
                className="w-full h-11 rounded-[12px] bg-secondary text-on-secondary text-[14px] font-semibold hover:opacity-90 disabled:opacity-60 inline-flex items-center justify-center gap-2 transition-opacity"
              >
                <Icon name="calendar_add_on" className="text-[19px]" />
                <span>{busy ? 'Saving to Database…' : 'Seed Next 50 Days to Database'}</span>
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSaveTask(e)}
              className="bg-surface-lowest border border-outline-variant rounded-[16px] p-5 flex flex-col gap-3 studio-shadow-sm"
            >
              <h2 className="font-headline text-[18px] font-semibold text-ink">
                Add or Edit Daily Task
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-[12px] font-semibold text-ink-muted">
                  Date
                  <input
                    type="date"
                    required
                    value={taskDate}
                    onChange={(e) => setTaskDate(e.target.value)}
                    className="h-10 px-3 rounded-[10px] bg-surface-low border border-outline-variant text-[13px] text-ink"
                  />
                </label>

                <label className="flex flex-col gap-1 text-[12px] font-semibold text-ink-muted">
                  Difficulty
                  <select
                    value={taskDifficulty}
                    onChange={(e) => setTaskDifficulty(e.target.value as SceneDifficulty)}
                    className="h-10 px-3 rounded-[10px] bg-surface-low border border-outline-variant text-[13px] text-ink"
                  >
                    {DIFFICULTIES.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1 text-[12px] font-semibold text-ink-muted">
                Canvas to Paint
                <select
                  value={taskSceneId}
                  onChange={(e) => {
                    setTaskSceneId(e.target.value);
                    const sc = getSceneById(e.target.value);
                    if (!taskTitle) setTaskTitle(sc.title);
                  }}
                  className="h-10 px-3 rounded-[10px] bg-surface-low border border-outline-variant text-[13px] text-ink"
                >
                  {allScenes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({s.categoryLabel})
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-[12px] font-semibold text-ink-muted">
                  Task Title
                  <input
                    type="text"
                    maxLength={100}
                    placeholder="Auto from canvas title"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    className="h-10 px-3 rounded-[10px] bg-surface-low border border-outline-variant text-[13px] text-ink"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[12px] font-semibold text-ink-muted">
                  Reward Name
                  <input
                    type="text"
                    maxLength={60}
                    value={taskReward}
                    onChange={(e) => setTaskReward(e.target.value)}
                    className="h-10 px-3 rounded-[10px] bg-surface-low border border-outline-variant text-[13px] text-ink"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1 text-[12px] font-semibold text-ink-muted">
                Short Description
                <textarea
                  rows={2}
                  maxLength={280}
                  placeholder="Optional friendly task note…"
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  className="p-3 rounded-[10px] bg-surface-low border border-outline-variant text-[13px] text-ink resize-none"
                />
              </label>

              <button
                type="submit"
                disabled={busy}
                className="h-10 px-5 rounded-[12px] bg-primary text-on-primary text-[14px] font-semibold hover:bg-primary-container disabled:opacity-60"
              >
                Save Daily Task
              </button>
            </form>
          </div>

          {/* Right: Scheduled Tasks Database List */}
          <div className="lg:col-span-7 bg-surface-lowest border border-outline-variant rounded-[16px] p-5 studio-shadow-sm flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-[18px] font-semibold text-ink">
                Scheduled Tasks in Database
              </h2>
              <span className="font-mono text-[12px] text-secondary tabular-nums">
                {dailyTasks.length} stored
              </span>
            </div>

            {dailyTasks.length === 0 ? (
              <div className="p-8 text-center rounded-[12px] bg-surface-low border border-outline-variant text-[13.5px] text-ink-muted">
                No tasks saved in Firebase yet. Click <strong>Seed Next 50 Days to Database</strong> to populate the next 50 days instantly.
              </div>
            ) : (
              <>
              <div className="flex flex-col gap-2">
                {pagedTasks.map((t) => {
                  const isToday = t.dateKey === todayKey;
                  const sc = getSceneById(t.sceneId);
                  return (
                    <div
                      key={t.dateKey}
                      className={`flex items-center justify-between gap-3 p-3 rounded-[12px] border ${
                        isToday
                          ? 'bg-secondary-container/40 border-secondary'
                          : 'bg-surface-low border-outline-variant'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="shrink-0 w-16 text-center px-2 py-1 rounded-[8px] bg-surface-lowest border border-outline-variant font-mono text-[11px] font-semibold text-ink">
                          {formatDateKeyLabel(t.dateKey)}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-semibold text-ink truncate">
                            {t.title} {isToday && <span className="text-secondary text-[11px]">(Today)</span>}
                          </div>
                          <div className="text-[11.5px] text-ink-muted truncate">
                            {sc.categoryLabel} · {t.difficulty} · {t.rewardName}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          title="Edit task"
                          onClick={() => handleEditTask(t)}
                          className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-surface text-ink-muted hover:text-ink"
                        >
                          <Icon name="edit" className="text-[17px]" />
                        </button>
                        <button
                          type="button"
                          title="Delete task"
                          disabled={busy}
                          onClick={() => void handleDeleteTask(t.dateKey)}
                          className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-primary/10 text-ink-muted hover:text-primary"
                        >
                          <Icon name="delete" className="text-[17px]" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <PaginationBar
                currentPage={safeTasksPage}
                totalItems={dailyTasks.length}
                pageSize={TASKS_PAGE_SIZE}
                onPageChange={setTasksPage}
                itemLabel="tasks"
              />
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Add / Edit Cloud Map Form */}
          <form
            onSubmit={(e) => void handleSaveMap(e)}
            className="lg:col-span-5 bg-surface-lowest border border-outline-variant rounded-[16px] p-5 studio-shadow-sm flex flex-col gap-3"
          >
            <h2 className="font-headline text-[18px] font-semibold text-ink">
              Publish New Cloud Map
            </h2>

            <label className="flex flex-col gap-1 text-[12px] font-semibold text-ink-muted">
              Map Title
              <input
                type="text"
                required
                maxLength={80}
                placeholder="e.g. Emerald Coral Cove"
                value={mapTitle}
                onChange={(e) => setMapTitle(e.target.value)}
                className="h-10 px-3 rounded-[10px] bg-surface-low border border-outline-variant text-[13px] text-ink"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-[12px] font-semibold text-ink-muted">
                Category
                <select
                  value={mapCategory}
                  onChange={(e) => setMapCategory(e.target.value as SceneCategory)}
                  className="h-10 px-3 rounded-[10px] bg-surface-low border border-outline-variant text-[13px] text-ink"
                >
                  {VALID_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-[12px] font-semibold text-ink-muted">
                Difficulty
                <select
                  value={mapDifficulty}
                  onChange={(e) => setMapDifficulty(e.target.value as SceneDifficulty)}
                  className="h-10 px-3 rounded-[10px] bg-surface-low border border-outline-variant text-[13px] text-ink"
                >
                  {DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-[12px] font-semibold text-ink-muted">
                Color Range
                <input
                  type="text"
                  maxLength={16}
                  value={mapRange}
                  onChange={(e) => setMapRange(e.target.value)}
                  className="h-10 px-3 rounded-[10px] bg-surface-low border border-outline-variant text-[13px] text-ink"
                />
              </label>

              <label className="flex flex-col gap-1 text-[12px] font-semibold text-ink-muted">
                Best Palette
                <select
                  value={mapPalette}
                  onChange={(e) => setMapPalette(e.target.value as PaletteId | '')}
                  className="h-10 px-3 rounded-[10px] bg-surface-low border border-outline-variant text-[13px] text-ink"
                >
                  <option value="">Default</option>
                  {PALETTES.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-1 text-[12px] font-semibold text-ink-muted">
              Color Artwork Image URL (https://)
              <input
                type="url"
                required
                placeholder="https://..."
                value={mapPreview}
                onChange={(e) => setMapPreview(e.target.value)}
                className="h-10 px-3 rounded-[10px] bg-surface-low border border-outline-variant text-[13px] text-ink"
              />
            </label>

            <label className="flex flex-col gap-1 text-[12px] font-semibold text-ink-muted">
              Optional Line-Art Image URL (https://)
              <input
                type="url"
                placeholder="Leave blank to auto-trace from artwork"
                value={mapLineArt}
                onChange={(e) => setMapLineArt(e.target.value)}
                className="h-10 px-3 rounded-[10px] bg-surface-low border border-outline-variant text-[13px] text-ink"
              />
            </label>

            {mapPreview.startsWith('https://') && (
              <div className="aspect-[16/9] rounded-[12px] overflow-hidden border border-outline-variant bg-surface-low">
                <img
                  src={mapPreview}
                  alt="Preview"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <label className="flex flex-col gap-1 text-[12px] font-semibold text-ink-muted">
              Description
              <textarea
                rows={2}
                maxLength={280}
                value={mapDesc}
                onChange={(e) => setMapDesc(e.target.value)}
                className="p-3 rounded-[10px] bg-surface-low border border-outline-variant text-[13px] text-ink resize-none"
              />
            </label>

            <div className="flex flex-wrap items-center gap-4 text-[13px] font-medium text-ink">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mapAutoInk}
                  onChange={(e) => setMapAutoInk(e.target.checked)}
                  className="accent-primary w-4 h-4"
                />
                <span>Auto-trace contours</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mapPublished}
                  onChange={(e) => setMapPublished(e.target.checked)}
                  className="accent-primary w-4 h-4"
                />
                <span>Published live</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="h-10 px-5 rounded-[12px] bg-primary text-on-primary text-[14px] font-semibold hover:bg-primary-container disabled:opacity-60"
            >
              {mapId ? 'Update Cloud Map' : 'Publish Cloud Map'}
            </button>
          </form>

          {/* Right: Cloud Maps List */}
          <div className="lg:col-span-7 bg-surface-lowest border border-outline-variant rounded-[16px] p-5 studio-shadow-sm flex flex-col gap-3">
            <h2 className="font-headline text-[18px] font-semibold text-ink">
              Cloud-Published Maps
            </h2>
            {catalogScenes.length === 0 ? (
              <div className="p-8 text-center rounded-[12px] bg-surface-low border border-outline-variant text-[13.5px] text-ink-muted">
                No cloud maps added yet. Add any HTTPS image URL on the left to make it appear live in every user&apos;s gallery without an app update.
              </div>
            ) : (
              <>
              <div className="flex flex-col gap-2.5">
                {pagedMaps.map((sc) => (
                  <div
                    key={sc.sceneId}
                    className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-[12px] bg-surface-low border border-outline-variant"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={sc.previewImage}
                        alt={sc.title}
                        referrerPolicy="no-referrer"
                        className="w-16 h-10 rounded-[8px] object-cover border border-outline-variant shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-[14px] font-semibold text-ink truncate">
                          {sc.title}
                        </div>
                        <div className="text-[11.5px] text-ink-muted">
                          {sc.category} · {sc.difficulty} ·{' '}
                          <span className={sc.published ? 'text-secondary font-semibold' : 'text-primary font-semibold'}>
                            {sc.published ? 'Live' : 'Draft'}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title="Open in Studio"
                        onClick={() => onOpenScene(sc.sceneId)}
                        className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-surface text-ink-muted hover:text-ink"
                      >
                        <Icon name="brush" className="text-[17px]" />
                      </button>
                      <button
                        type="button"
                        title={sc.published ? 'Hide from gallery' : 'Publish live'}
                        onClick={() => void handleTogglePublish(sc)}
                        className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-surface text-ink-muted hover:text-ink"
                      >
                        <Icon name={sc.published ? 'visibility' : 'visibility_off'} className="text-[17px]" />
                      </button>
                      <button
                        type="button"
                        title="Edit map"
                        onClick={() => handleEditMap(sc)}
                        className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-surface text-ink-muted hover:text-ink"
                      >
                        <Icon name="edit" className="text-[17px]" />
                      </button>
                      <button
                        type="button"
                        title="Delete map"
                        onClick={() => void handleDeleteMap(sc.sceneId)}
                        className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-primary/10 text-ink-muted hover:text-primary"
                      >
                        <Icon name="delete" className="text-[17px]" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <PaginationBar
                currentPage={safeMapsPage}
                totalItems={catalogScenes.length}
                pageSize={MAPS_PAGE_SIZE}
                onPageChange={setMapsPage}
                itemLabel="maps"
              />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
