import type { User } from 'firebase/auth';
import { AppView } from '../types';
import { Icon } from './Icon';
import { PWAInstallButton } from './PWAInstallButton';
import { CloudSyncStatus, GoogleAccountButton } from './GoogleAccountButton';

interface StudioHeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  streakDays: number;
  uncoloredMapsCount: number;
  unlockedBadgeCount: number;
  totalBadgeCount: number;
  user: User | null;
  authReady: boolean;
  syncStatus: CloudSyncStatus;
  onSignIn: () => void;
  onSignOut: () => void;
  onSyncNow: () => void;
  onOpenHelp: () => void;
  onOpenExit: () => void;
  onStatus: (msg: string) => void;
}

const PRIMARY_SHELL_TABS: { id: AppView; label: string; icon: string }[] = [
  { id: 'studio', label: 'Studio', icon: 'brush' },
  { id: 'gallery', label: 'Gallery', icon: 'grid_view' },
  { id: 'adventure', label: 'Adventure', icon: 'explore' },
  { id: 'artworks', label: 'My Artworks', icon: 'collections' },
];

const SECONDARY_ROUTES: { id: AppView; label: string; icon: string }[] = [
  { id: 'maps', label: 'Map Designs', icon: 'map' },
  { id: 'challenge', label: 'Daily Challenge', icon: 'local_fire_department' },
  { id: 'badges', label: 'Badges', icon: 'military_tech' },
  { id: 'settings', label: 'Palette & Settings', icon: 'tune' },
];

const MOBILE_NAV: { id: AppView; label: string; icon: string }[] = [
  { id: 'gallery', label: 'Gallery', icon: 'grid_view' },
  { id: 'adventure', label: 'Adventure', icon: 'explore' },
  { id: 'maps', label: 'Maps', icon: 'map' },
  { id: 'challenge', label: 'Daily', icon: 'emoji_events' },
  { id: 'artworks', label: 'Artworks', icon: 'collections' },
];

export function StudioHeader({
  activeView,
  onNavigate,
  streakDays,
  uncoloredMapsCount,
  unlockedBadgeCount,
  totalBadgeCount,
  user,
  authReady,
  syncStatus,
  onSignIn,
  onSignOut,
  onSyncNow,
  onOpenHelp,
  onOpenExit,
  onStatus,
}: StudioHeaderProps) {
  const contextualBadge = (() => {
    if (activeView === 'maps') {
      return { icon: 'map', text: `${uncoloredMapsCount} Uncolored Maps`, target: 'maps' as AppView };
    }
    if (activeView === 'challenge') {
      return { icon: 'local_fire_department', text: `${streakDays} Day Streak`, target: 'challenge' as AppView };
    }
    if (activeView === 'badges') {
      return { icon: 'military_tech', text: `${unlockedBadgeCount} / ${totalBadgeCount} Badges`, target: 'badges' as AppView };
    }
    return { icon: 'local_fire_department', text: `${streakDays} Day Streak`, target: 'challenge' as AppView };
  })();

  return (
    <>
      {/* Clean Mobile Top Bar (< md): Logo + Title | Account + Settings */}
      <header className="md:hidden flex items-center justify-between gap-2 px-1 pt-[max(env(safe-area-inset-top),0.5rem)] pb-1.5">
        <button
          type="button"
          onClick={() => onNavigate('gallery')}
          className="flex items-center gap-2.5 text-left min-w-0 focus-visible:outline-none"
        >
          <img
            src="/icon-logo-sm.png"
            alt="ColorQuest Atlas"
            className="w-9 h-9 rounded-[11px] object-cover border border-outline-variant/50 shrink-0 shadow-xs"
          />
          <span className="font-headline text-[19px] font-semibold text-ink truncate leading-none">
            ColorQuest Atlas
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <GoogleAccountButton
            user={user}
            authReady={authReady}
            syncStatus={syncStatus}
            onSignIn={onSignIn}
            onSignOut={onSignOut}
            onSyncNow={onSyncNow}
            variant="compact"
          />
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            aria-label="Settings"
            title="Settings"
            className={`inline-flex items-center justify-center w-9 h-9 rounded-full border transition-colors shrink-0 ${
              activeView === 'settings'
                ? 'bg-secondary-container text-on-secondary-container border-secondary'
                : 'bg-surface-lowest text-ink border-outline-variant'
            }`}
          >
            <Icon name="settings" className="text-[19px]" />
          </button>
        </div>
      </header>

      {/* Desktop App Shell Header (md+) */}
      <header className="hidden md:flex items-center justify-between gap-4 bg-surface-low border border-outline-variant rounded-[16px] px-5 py-2.5">
        <button
          type="button"
          onClick={() => onNavigate('gallery')}
          className="flex items-center gap-2.5 text-left shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
        >
          <img
            src="/icon-logo-sm.png"
            alt="ColorQuest Atlas"
            className="w-10 h-10 rounded-[12px] object-cover border border-outline-variant/50 shrink-0 shadow-xs"
          />
          <div className="flex flex-col leading-tight">
            <span className="font-headline text-[21px] font-semibold text-ink leading-tight whitespace-nowrap">
              ColorQuest Atlas
            </span>
            <span className="text-[11.5px] font-medium text-ink-muted whitespace-nowrap">
              Paint by Numbers
            </span>
          </div>
        </button>

        <nav
          aria-label="Primary studio navigation"
          className="inline-flex items-center gap-1 p-1 bg-surface rounded-full border border-outline-variant"
        >
          {PRIMARY_SHELL_TABS.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(item.id)}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[13.5px] font-semibold whitespace-nowrap shrink-0 transition-colors duration-100 ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'text-ink-muted hover:bg-surface-high hover:text-ink'
                }`}
              >
                <Icon name={item.icon} filled={active} className="text-[18px]" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <GoogleAccountButton
            user={user}
            authReady={authReady}
            syncStatus={syncStatus}
            onSignIn={onSignIn}
            onSignOut={onSignOut}
            onSyncNow={onSyncNow}
            variant="compact"
          />

          <PWAInstallButton variant="compact" onStatus={onStatus} />

          <button
            type="button"
            onClick={onOpenHelp}
            title="Guide & Keyboard Shortcuts"
            aria-label="Guide and shortcuts"
            className="inline-flex items-center justify-center w-10 h-10 rounded-[12px] bg-surface-lowest text-ink border border-outline-variant hover:bg-surface transition-colors shrink-0"
          >
            <Icon name="help" className="text-[19px]" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate(contextualBadge.target)}
            className="hidden 2xl:inline-flex items-center gap-1.5 px-4 h-10 bg-secondary-container text-on-secondary-container rounded-full border border-outline-variant font-mono text-[12px] font-medium tabular-nums whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
          >
            <Icon name={contextualBadge.icon} className="text-[16px]" />
            <span>{contextualBadge.text}</span>
          </button>

          <button
            type="button"
            onClick={onOpenExit}
            title="Close Session"
            aria-label="Close session"
            className="inline-flex items-center justify-center w-10 h-10 rounded-[12px] bg-surface-lowest text-ink-muted hover:text-primary border border-outline-variant hover:bg-surface transition-colors shrink-0"
          >
            <Icon name="power_settings_new" className="text-[19px]" />
          </button>
        </div>
      </header>

      {/* Secondary Stitch Screen Switcher Strip (Maps, Daily Challenge, Badges, Palette & Settings) */}
      <div className="hidden md:flex items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-2 flex-wrap">
          {SECONDARY_ROUTES.map((route) => {
            const active = activeView === route.id;
            return (
              <button
                key={route.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(route.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] font-semibold border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-secondary-container text-on-secondary-container border-secondary'
                    : 'bg-surface-lowest text-ink-muted border-outline-variant hover:bg-surface-low hover:text-ink'
                }`}
              >
                <Icon name={route.icon} filled={active} className="text-[16px]" />
                <span>{route.label}</span>
              </button>
            );
          })}
        </div>
        <span className="font-mono text-[12px] text-ink-muted tabular-nums">
          {unlockedBadgeCount} / {totalBadgeCount} Seals · {uncoloredMapsCount} Maps Ready
        </span>
      </div>

      {/* Exact Stitch Fixed Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface-lowest border-t border-outline-variant"
      >
        <div className="max-w-md mx-auto grid grid-cols-5 h-16">
          {MOBILE_NAV.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                  active ? 'text-primary' : 'text-ink-muted'
                }`}
              >
                <Icon name={item.icon} filled={active} className="text-[20px]" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
