import { useState } from 'react';
import type { User } from 'firebase/auth';
import { PaletteId, StudioPreferences } from '../types';
import { MAX_PALETTE_COLORS, PALETTES, letterToNumber } from '../data/palettes';
import { Icon } from './Icon';
import { PWAInstallButton } from './PWAInstallButton';
import { CloudSyncStatus, GoogleAccountButton } from './GoogleAccountButton';
import { isAdminUser } from '../utils/catalogCloud';

interface SettingsViewProps {
  activePaletteId: PaletteId;
  preferences: StudioPreferences;
  lastSavedLabel: string;
  user: User | null;
  authReady: boolean;
  syncStatus: CloudSyncStatus;
  onSignIn: () => void;
  onSignOut: () => void;
  onSyncNow: () => void;
  onSelectPalette: (id: PaletteId) => void;
  onUpdatePreferences: (patch: Partial<StudioPreferences>) => void;
  onApplyToStudio: () => void;
  onResetAllProgress: () => void;
  onOpenHelp: () => void;
  onOpenBadges?: () => void;
  onOpenAdmin?: () => void;
  onOpenExit: () => void;
  onStatus: (msg: string) => void;
}

export function SettingsView({
  activePaletteId,
  preferences,
  lastSavedLabel,
  user,
  authReady,
  syncStatus,
  onSignIn,
  onSignOut,
  onSyncNow,
  onSelectPalette,
  onUpdatePreferences,
  onApplyToStudio,
  onResetAllProgress,
  onOpenHelp,
  onOpenBadges,
  onOpenAdmin,
  onOpenExit,
  onStatus,
}: SettingsViewProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Exact Stitch Curated Pigment Palettes */}
        <section className="lg:col-span-7 bg-surface-lowest border border-outline-variant rounded-[16px] studio-shadow p-6 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h1 className="font-headline text-[22px] font-semibold text-ink">
                Curated Pigment Sets
              </h1>
              <p className="text-[14px] text-ink-muted">
                Choose an artist palette to pair with your full 1–{MAX_PALETTE_COLORS} ({MAX_PALETTE_COLORS} colors) numbered regions.
              </p>
            </div>
            <button
              type="button"
              onClick={onApplyToStudio}
              className="shrink-0 inline-flex items-center justify-center gap-1.5 h-10 px-5 bg-primary text-on-primary rounded-[12px] text-[14px] font-semibold shadow-sm hover:bg-primary-container"
            >
              <Icon name="check" className="text-[18px]" />
              <span>Apply to Studio</span>
            </button>
          </div>

          <div className="flex flex-col gap-4">
            {PALETTES.map((palette) => {
              const active = palette.id === activePaletteId;
              return (
                <button
                  key={palette.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectPalette(palette.id)}
                  className={`text-left p-4 rounded-[12px] flex items-center justify-between gap-4 transition-colors ${
                    active
                      ? 'border-2 border-primary bg-surface-low'
                      : 'border border-outline-variant bg-surface-lowest hover:bg-surface-low'
                  }`}
                >
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[16px] font-semibold text-ink">
                      {palette.name}
                      {active ? ' (Active)' : ''}
                    </span>
                    <span className="text-[14px] text-ink-muted">{palette.subtitle}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {palette.previewHexes.map((hex) => (
                      <span
                        key={hex}
                        className="w-6 h-6 rounded-full border border-outline-variant"
                        style={{ backgroundColor: hex }}
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Exact Stitch Studio Preferences */}
        <section className="lg:col-span-5 bg-surface-lowest border border-outline-variant rounded-[16px] studio-shadow p-6 flex flex-col gap-4">
          <h2 className="font-headline text-[22px] font-semibold text-ink">Studio Preferences</h2>
          <div className="flex flex-col gap-4">
            <label className="flex items-center justify-between gap-4 p-4 rounded-[12px] bg-surface-low border border-outline-variant cursor-pointer">
              <div className="flex flex-col">
                <span className="text-[16px] font-semibold text-ink">Number Region Hints</span>
                <span className="text-[14px] text-ink-muted">
                  Highlight matching numbers on swatch tap
                </span>
              </div>
              <input
                type="checkbox"
                checked={preferences.alphabetHints}
                onChange={(e) => onUpdatePreferences({ alphabetHints: e.target.checked })}
                className="w-5 h-5 rounded border-outline accent-primary cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-4 p-4 rounded-[12px] bg-surface-low border border-outline-variant cursor-pointer">
              <div className="flex flex-col">
                <span className="text-[16px] font-semibold text-ink">Hide Numbers After Fill</span>
                <span className="text-[14px] text-ink-muted">
                  Fade number labels once a region is painted
                </span>
              </div>
              <input
                type="checkbox"
                checked={preferences.hideLettersAfterFill}
                onChange={(e) => onUpdatePreferences({ hideLettersAfterFill: e.target.checked })}
                className="w-5 h-5 rounded border-outline accent-primary cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-4 p-4 rounded-[12px] bg-surface-low border border-outline-variant cursor-pointer">
              <div className="flex flex-col">
                <span className="text-[16px] font-semibold text-ink">Gentle Brush Sound</span>
                <span className="text-[14px] text-ink-muted">
                  Soft watercolor chime on region completion
                </span>
              </div>
              <input
                type="checkbox"
                checked={preferences.gentleBrushSound}
                onChange={(e) => onUpdatePreferences({ gentleBrushSound: e.target.checked })}
                className="w-5 h-5 rounded border-outline accent-primary cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-4 p-4 rounded-[12px] bg-surface-low border border-outline-variant cursor-pointer">
              <div className="flex flex-col">
                <span className="text-[16px] font-semibold text-ink">Dark Studio Mode</span>
                <span className="text-[14px] text-ink-muted">
                  Switch between warm parchment and dark canvas
                </span>
              </div>
              <input
                type="checkbox"
                checked={preferences.darkMode}
                onChange={(e) => onUpdatePreferences({ darkMode: e.target.checked })}
                className="w-5 h-5 rounded border-outline accent-primary cursor-pointer"
              />
            </label>

            <div className="pt-2 border-t border-outline-variant/60">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="w-full inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-[12px] border border-outline-variant bg-surface-lowest text-ink-muted hover:text-ink hover:bg-surface text-[14px] font-semibold"
                >
                  <Icon name="refresh" className="text-[18px]" />
                  <span>Reset All Studio Progress</span>
                </button>
              ) : (
                <div className="p-3 rounded-[12px] bg-surface-variant/60 border border-outline-variant flex items-center justify-between gap-3">
                  <span className="text-[12px] font-semibold text-ink">Clear all canvases?</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="px-3 py-1 rounded-[8px] text-[12px] font-semibold bg-surface-lowest text-ink border border-outline-variant"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onResetAllProgress();
                        setConfirmReset(false);
                      }}
                      className="px-3 py-1 rounded-[8px] text-[12px] font-semibold bg-primary text-on-primary"
                    >
                      Confirm
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Google Cloud Sync, Offline Install, Guide & Session Lifecycle */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-surface-lowest border border-outline-variant rounded-[16px] studio-shadow p-6 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-headline text-[20px] font-semibold text-ink">
                Google Account &amp; Cloud Sync
              </h2>
              <p className="text-[12.5px] text-ink-muted">
                Sync effortlessly across phones — no manual backup files needed.
              </p>
            </div>
            <span className="shrink-0 font-mono text-[11px] font-semibold text-secondary bg-secondary-container px-2.5 py-1 rounded-full">
              {lastSavedLabel}
            </span>
          </div>

          <GoogleAccountButton
            user={user}
            authReady={authReady}
            syncStatus={syncStatus}
            onSignIn={onSignIn}
            onSignOut={onSignOut}
            onSyncNow={onSyncNow}
            variant="card"
          />
        </div>

        <div className="bg-surface-lowest border border-outline-variant rounded-[16px] studio-shadow p-6 flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-[20px] font-semibold text-ink">
              App, Help &amp; Session
            </h2>
            <p className="text-[13px] text-ink-muted">
              Install for full-screen offline access, review shortcuts, or close your session cleanly.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <PWAInstallButton variant="full" onStatus={onStatus} />
            {onOpenBadges && (
              <button
                type="button"
                onClick={onOpenBadges}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-[12px] bg-surface-low border border-outline-variant text-ink text-[13px] font-semibold hover:bg-surface transition-colors"
              >
                <Icon name="military_tech" className="text-[18px]" />
                <span>Badges</span>
              </button>
            )}
            {onOpenAdmin && isAdminUser(user) && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-[12px] bg-secondary text-on-secondary text-[13px] font-semibold hover:opacity-90 transition-opacity"
              >
                <Icon name="admin_panel_settings" className="text-[18px]" />
                <span>Admin Studio</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenHelp}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-[12px] bg-surface-low border border-outline-variant text-ink text-[13px] font-semibold hover:bg-surface transition-colors"
            >
              <Icon name="keyboard" className="text-[18px]" />
              <span>Guide &amp; Shortcuts</span>
            </button>
            <button
              type="button"
              onClick={onOpenExit}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-[12px] border border-primary/40 text-primary bg-surface-lowest hover:bg-primary/10 text-[13px] font-semibold transition-colors"
            >
              <Icon name="power_settings_new" className="text-[18px]" />
              <span>Close Session</span>
            </button>
          </div>
        </div>
      </section>

      {/* Play Store & Brand Assets */}
      <section className="bg-surface-lowest border border-outline-variant rounded-[16px] studio-shadow p-6 flex flex-col gap-4">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-headline text-[20px] font-semibold text-ink">
            Brand &amp; Play Store Assets
          </h2>
          <p className="text-[13px] text-ink-muted">
            Ready-to-upload logo icons, Android adaptive icon, and Google Play feature banner generated at exact store dimensions.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <a
            href="/playstore/playstore-icon-512x512.png"
            download="colorquest-playstore-icon-512x512.png"
            className="flex items-center gap-3 p-3 rounded-[12px] bg-surface-low border border-outline-variant hover:border-primary transition-colors"
          >
            <img
              src="/playstore/playstore-icon-512x512.png"
              alt="Play Store 512x512 Icon"
              className="w-12 h-12 rounded-[10px] object-cover shrink-0 border border-outline-variant/60"
            />
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-ink truncate">Play Store Icon</div>
              <div className="font-mono text-[11px] text-ink-muted">512×512 PNG</div>
            </div>
          </a>

          <a
            href="/playstore/playstore-feature-1024x500.png"
            download="colorquest-feature-graphic-1024x500.png"
            className="flex items-center gap-3 p-3 rounded-[12px] bg-surface-low border border-outline-variant hover:border-primary transition-colors"
          >
            <img
              src="/playstore/playstore-feature-1024x500.png"
              alt="Play Store 1024x500 Feature Graphic"
              className="w-16 h-10 rounded-[8px] object-cover shrink-0 border border-outline-variant/60"
            />
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-ink truncate">Feature Graphic</div>
              <div className="font-mono text-[11px] text-ink-muted">1024×500 PNG</div>
            </div>
          </a>

          <a
            href="/playstore/adaptive-icon-432x432.png"
            download="colorquest-adaptive-icon-432x432.png"
            className="flex items-center gap-3 p-3 rounded-[12px] bg-surface-low border border-outline-variant hover:border-primary transition-colors"
          >
            <img
              src="/playstore/adaptive-icon-432x432.png"
              alt="Android Adaptive Icon"
              className="w-12 h-12 rounded-full object-cover shrink-0 border border-outline-variant/60"
            />
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-ink truncate">Adaptive Icon</div>
              <div className="font-mono text-[11px] text-ink-muted">432×432 PNG</div>
            </div>
          </a>

          <a
            href="/pwa-maskable-512x512.png"
            download="colorquest-maskable-512x512.png"
            className="flex items-center gap-3 p-3 rounded-[12px] bg-surface-low border border-outline-variant hover:border-primary transition-colors"
          >
            <img
              src="/pwa-maskable-512x512.png"
              alt="Maskable App Icon"
              className="w-12 h-12 rounded-[10px] object-cover shrink-0 border border-outline-variant/60"
            />
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-ink truncate">Maskable Icon</div>
              <div className="font-mono text-[11px] text-ink-muted">512×512 PNG</div>
            </div>
          </a>
        </div>
      </section>

      {/* Complete 1–60 Pigment Reference */}
      <section className="bg-surface-lowest border border-outline-variant rounded-[16px] studio-shadow p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-headline text-[20px] font-semibold text-ink">
            Active 1–{MAX_PALETTE_COLORS} Pigment Guide
          </h2>
          <span className="font-mono text-[12px] text-secondary">{MAX_PALETTE_COLORS} Artist Colors</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-2.5">
          {(PALETTES.find((p) => p.id === activePaletteId) ?? PALETTES[0]).swatches.map((sw) => (
            <div
              key={sw.letter}
              className="flex items-center gap-2 p-2 rounded-[10px] bg-surface-low border border-outline-variant"
            >
              <span
                style={{
                  backgroundColor: sw.hex,
                  color: sw.darkText ? '#1C1C17' : '#FFFFFF',
                }}
                className="shrink-0 w-8 h-8 rounded-full border border-outline-variant flex items-center justify-center font-headline text-[13px] font-bold"
              >
                {letterToNumber(sw.letter)}
              </span>
              <span className="text-[12px] font-medium text-ink truncate">{sw.name}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
