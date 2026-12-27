import { useEffect } from 'react';
import { Icon } from './Icon';

interface ExitSessionModalProps {
  open: boolean;
  sessionRegionsPainted: number;
  activeScenesCount: number;
  completedScenesCount: number;
  streakDays: number;
  unlockedBadgeCount: number;
  totalBadgeCount: number;
  lastSavedLabel: string;
  cloudEmail: string | null;
  onCancel: () => void;
  onSignInGoogle: () => void;
  onConfirmClose: () => void;
}

export function ExitSessionModal({
  open,
  sessionRegionsPainted,
  activeScenesCount,
  completedScenesCount,
  streakDays,
  unlockedBadgeCount,
  totalBadgeCount,
  lastSavedLabel,
  cloudEmail,
  onCancel,
  onSignInGoogle,
  onConfirmClose,
}: ExitSessionModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exit-modal-title"
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-ink/45 backdrop-blur-xs"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md bg-surface-lowest border border-outline-variant rounded-[20px] p-6 studio-shadow flex flex-col gap-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-[14px] bg-primary/15 text-primary flex items-center justify-center shrink-0">
              <Icon name="logout" className="text-[22px]" />
            </div>
            <div>
              <h2 id="exit-modal-title" className="font-headline text-[20px] font-semibold text-ink">
                Close Painting Session?
              </h2>
              <p className="text-[12.5px] text-secondary font-medium inline-flex items-center gap-1">
                <Icon name={cloudEmail ? 'cloud_done' : 'check_circle'} filled className="text-[15px]" />
                {cloudEmail ? `Synced to ${cloudEmail}` : `Saved on device · ${lastSavedLabel}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Stay in studio"
            className="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:bg-surface hover:text-ink"
          >
            <Icon name="close" className="text-[18px]" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-3 rounded-[12px] bg-surface-low border border-outline-variant">
            <span className="font-mono text-[20px] font-bold text-ink tabular-nums">
              {sessionRegionsPainted}
            </span>
            <p className="text-[12px] text-ink-muted">Regions this session</p>
          </div>
          <div className="p-3 rounded-[12px] bg-surface-low border border-outline-variant">
            <span className="font-mono text-[20px] font-bold text-ink tabular-nums">
              {activeScenesCount}
            </span>
            <p className="text-[12px] text-ink-muted">
              Started ({completedScenesCount} done)
            </p>
          </div>
          <div className="p-3 rounded-[12px] bg-surface-low border border-outline-variant">
            <span className="font-mono text-[20px] font-bold text-ink tabular-nums">
              {streakDays}d
            </span>
            <p className="text-[12px] text-ink-muted">Painting streak</p>
          </div>
          <div className="p-3 rounded-[12px] bg-surface-low border border-outline-variant">
            <span className="font-mono text-[20px] font-bold text-ink tabular-nums">
              {unlockedBadgeCount}/{totalBadgeCount}
            </span>
            <p className="text-[12px] text-ink-muted">Badges unlocked</p>
          </div>
        </div>

        {!cloudEmail && (
          <button
            type="button"
            onClick={onSignInGoogle}
            className="w-full h-10 rounded-[12px] bg-secondary-container border border-secondary/30 text-on-secondary-container text-[13px] font-semibold hover:opacity-90 inline-flex items-center justify-center gap-2 transition-opacity"
          >
            <Icon name="cloud_upload" className="text-[18px]" />
            <span>Sign in with Google to Sync to Any Phone</span>
          </button>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="h-10 rounded-[12px] bg-surface-lowest border border-outline-variant text-ink text-[14px] font-semibold hover:bg-surface transition-colors"
          >
            Keep Painting
          </button>
          <button
            type="button"
            onClick={onConfirmClose}
            className="h-10 rounded-[12px] bg-primary text-on-primary text-[14px] font-semibold hover:bg-primary-container transition-colors"
          >
            Close Session
          </button>
        </div>
      </div>
    </div>
  );
}
