import { Icon } from './Icon';

interface AppFooterProps {
  lastSavedLabel: string;
  cloudEmail: string | null;
  onOpenHelp: () => void;
  onOpenCloudSync: () => void;
  onOpenExit: () => void;
}

export function AppFooter({
  lastSavedLabel,
  cloudEmail,
  onOpenHelp,
  onOpenCloudSync,
  onOpenExit,
}: AppFooterProps) {
  return (
    <footer className="hidden md:flex mt-4 bg-surface-low border border-outline-variant rounded-[16px] px-5 py-4 items-center justify-between gap-3 text-[12.5px] text-ink-muted">
      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
        <span className="font-headline font-semibold text-ink">ColorQuest Atlas</span>
        <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-surface-lowest border border-outline-variant">
          v2.0
        </span>
        <span className="inline-flex items-center gap-1 text-secondary font-medium">
          <Icon name={cloudEmail ? 'cloud_done' : 'verified_user'} className="text-[15px]" />
          {cloudEmail ? `Synced · ${cloudEmail}` : `Saved locally · ${lastSavedLabel}`}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 font-semibold">
        <button type="button" onClick={onOpenHelp} className="hover:text-ink transition-colors">
          Guide &amp; Shortcuts
        </button>
        <button type="button" onClick={onOpenCloudSync} className="hover:text-ink transition-colors">
          Google Cloud Sync
        </button>
        <button type="button" onClick={onOpenExit} className="text-primary hover:underline">
          Close Session
        </button>
      </div>
    </footer>
  );
}
