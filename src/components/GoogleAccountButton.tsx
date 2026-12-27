import { useState } from 'react';
import type { User } from 'firebase/auth';
import { Icon } from './Icon';

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

interface GoogleAccountButtonProps {
  user: User | null;
  authReady: boolean;
  syncStatus: CloudSyncStatus;
  onSignIn: () => void;
  onSignOut: () => void;
  onSyncNow?: () => void;
  variant?: 'compact' | 'card';
}

function GoogleLogo({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function GoogleAccountButton({
  user,
  authReady,
  syncStatus,
  onSignIn,
  onSignOut,
  onSyncNow,
  variant = 'compact',
}: GoogleAccountButtonProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const statusLabel =
    syncStatus === 'syncing'
      ? 'Syncing…'
      : syncStatus === 'synced'
        ? 'Cloud synced'
        : syncStatus === 'error'
          ? 'Sync paused'
          : 'Connected';

  if (variant === 'card') {
    if (!user) {
      return (
        <div className="flex flex-col gap-3">
          <p className="text-[13px] text-ink-muted">
            Sign in with your Google / Gmail account to save your painted maps, streak, and badges automatically. Open ColorQuest Atlas on any new phone, sign in, and all your progress appears instantly.
          </p>
          <button
            type="button"
            disabled={!authReady}
            onClick={onSignIn}
            className="self-start inline-flex items-center gap-2.5 h-11 px-5 rounded-[12px] bg-surface-lowest text-ink border border-outline-variant hover:border-primary hover:bg-surface-low text-[14px] font-semibold shadow-xs transition-colors disabled:opacity-50"
          >
            <GoogleLogo className="w-[18px] h-[18px]" />
            <span>Continue with Google</span>
          </button>
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-[14px] bg-surface-low border border-outline-variant">
          <div className="flex items-center gap-3 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName ?? 'Google account'}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover border border-outline-variant shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-primary text-on-primary font-headline font-semibold flex items-center justify-center shrink-0">
                {(user.displayName || user.email || 'G')[0].toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-ink truncate">
                {user.displayName || 'Google Account'}
              </div>
              <div className="text-[12px] text-ink-muted truncate">{user.email}</div>
            </div>
          </div>

          <span
            className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border ${
              syncStatus === 'error'
                ? 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]'
                : 'bg-secondary-container text-on-secondary-container border-secondary/30'
            }`}
          >
            <Icon
              name={syncStatus === 'syncing' ? 'sync' : syncStatus === 'error' ? 'cloud_off' : 'cloud_done'}
              className={`text-[15px] ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
            />
            <span>{statusLabel}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onSyncNow && (
            <button
              type="button"
              disabled={syncStatus === 'syncing'}
              onClick={onSyncNow}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-[12px] bg-primary text-on-primary text-[13px] font-semibold hover:bg-primary-container transition-colors disabled:opacity-60"
            >
              <Icon name="sync" className={`text-[18px] ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
              <span>Sync Now</span>
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-[12px] bg-surface-lowest border border-outline-variant text-ink text-[13px] font-semibold hover:bg-surface transition-colors"
          >
            <Icon name="logout" className="text-[18px]" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    );
  }

  // Compact header control
  if (!user) {
    return (
      <button
        type="button"
        disabled={!authReady}
        onClick={onSignIn}
        title="Sign in with Google to sync progress across phones"
        aria-label="Sign in with Google"
        className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-10 px-3 rounded-[12px] bg-surface-lowest text-ink border border-outline-variant hover:border-primary hover:bg-surface text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
      >
        <GoogleLogo className="w-4 h-4 shrink-0" />
        <span className="hidden lg:inline">Sign in</span>
      </button>
    );
  }

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setMenuOpen((v) => !v)}
        title={`${user.email ?? 'Google account'} · ${statusLabel}`}
        aria-label="Google account and sync status"
        aria-expanded={menuOpen}
        className="relative inline-flex items-center gap-1.5 h-9 sm:h-10 pl-1.5 pr-2.5 rounded-full bg-surface-lowest border border-outline-variant hover:border-primary transition-colors"
      >
        {user.photoURL ? (
          <img
            src={user.photoURL}
            alt={user.displayName ?? 'Account'}
            referrerPolicy="no-referrer"
            className="w-6 h-6 sm:w-7 sm:h-7 rounded-full object-cover"
          />
        ) : (
          <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary text-on-primary text-[12px] font-bold flex items-center justify-center">
            {(user.displayName || user.email || 'G')[0].toUpperCase()}
          </div>
        )}
        <Icon
          name={syncStatus === 'syncing' ? 'sync' : syncStatus === 'error' ? 'cloud_off' : 'cloud_done'}
          className={`text-[16px] ${
            syncStatus === 'error' ? 'text-primary' : 'text-secondary'
          } ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
        />
      </button>

      {menuOpen && (
        <>
          <button
            type="button"
            aria-label="Close account menu"
            className="fixed inset-0 z-40 cursor-default"
            onClick={() => setMenuOpen(false)}
          />
          <div className="absolute right-0 mt-2 w-64 z-50 bg-surface-lowest border border-outline-variant rounded-[16px] p-3 studio-shadow flex flex-col gap-2.5">
            <div className="flex flex-col px-1">
              <span className="text-[13px] font-semibold text-ink truncate">
                {user.displayName || 'Google Account'}
              </span>
              <span className="text-[11.5px] text-ink-muted truncate">{user.email}</span>
              <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-secondary">
                <Icon
                  name={syncStatus === 'syncing' ? 'sync' : syncStatus === 'error' ? 'cloud_off' : 'cloud_done'}
                  className="text-[14px]"
                />
                {statusLabel}
              </span>
            </div>
            <div className="h-px bg-outline-variant" />
            {onSyncNow && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onSyncNow();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-[13px] font-semibold text-ink hover:bg-surface-low transition-colors"
              >
                <Icon name="sync" className="text-[17px]" />
                <span>Sync Now</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onSignOut();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-[13px] font-semibold text-primary hover:bg-primary/10 transition-colors"
            >
              <Icon name="logout" className="text-[17px]" />
              <span>Sign out</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
