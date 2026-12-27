import { Icon } from './Icon';

interface SessionClosedScreenProps {
  sessionRegionsPainted: number;
  completedScenesCount: number;
  streakDays: number;
  lastSavedLabel: string;
  cloudEmail: string | null;
  onReopen: () => void;
  onSignInGoogle: () => void;
}

export function SessionClosedScreen({
  sessionRegionsPainted,
  completedScenesCount,
  streakDays,
  lastSavedLabel,
  cloudEmail,
  onReopen,
  onSignInGoogle,
}: SessionClosedScreenProps) {
  return (
    <div className="min-h-screen bg-bg text-ink flex items-center justify-center p-6 font-body">
      <div className="w-full max-w-md bg-surface-lowest border border-outline-variant rounded-[24px] p-8 studio-shadow flex flex-col items-center text-center gap-5">
        <img
          src="/icon-logo-sm.png"
          alt="ColorQuest Atlas"
          className="w-16 h-16 rounded-[18px] object-cover border border-outline-variant/60 shadow-sm"
        />

        <div className="flex flex-col gap-1.5">
          <h1 className="font-headline text-[26px] font-semibold text-ink">
            Studio Closed Safely
          </h1>
          <p className="text-[14px] text-ink-muted">
            {cloudEmail
              ? `All your progress is synced to ${cloudEmail} and ready on any phone.`
              : `Progress is saved on this device (${lastSavedLabel}). Sign in with Google anytime to carry it to another phone.`}
          </p>
        </div>

        <div className="w-full grid grid-cols-3 gap-2 py-3 border-y border-outline-variant">
          <div className="flex flex-col">
            <span className="font-mono text-[18px] font-bold text-ink tabular-nums">
              {sessionRegionsPainted}
            </span>
            <span className="text-[11px] text-ink-muted">Painted today</span>
          </div>
          <div className="flex flex-col">
            <span className="font-mono text-[18px] font-bold text-ink tabular-nums">
              {completedScenesCount}
            </span>
            <span className="text-[11px] text-ink-muted">Finished maps</span>
          </div>
          <div className="flex flex-col">
            <span className="font-mono text-[18px] font-bold text-ink tabular-nums">
              {streakDays}d
            </span>
            <span className="text-[11px] text-ink-muted">Streak</span>
          </div>
        </div>

        <div className="w-full flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onReopen}
            className="w-full h-11 rounded-[12px] bg-primary text-on-primary text-[15px] font-semibold hover:bg-primary-container transition-colors inline-flex items-center justify-center gap-2"
          >
            <Icon name="palette" className="text-[19px]" />
            <span>Reopen Studio</span>
          </button>
          {!cloudEmail && (
            <button
              type="button"
              onClick={onSignInGoogle}
              className="w-full h-10 rounded-[12px] bg-surface-low border border-outline-variant text-ink text-[13px] font-semibold hover:bg-surface transition-colors inline-flex items-center justify-center gap-1.5"
            >
              <Icon name="cloud_upload" className="text-[17px]" />
              <span>Sign in with Google to Sync</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
