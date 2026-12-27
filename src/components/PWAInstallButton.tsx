import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Icon } from './Icon';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'full';
  onStatus?: (msg: string) => void;
}

export function PWAInstallButton({ variant = 'compact', onStatus }: PWAInstallButtonProps) {
  const { canPromptInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showInstructions, setShowInstructions] = useState(false);

  if (isInstalled) {
    if (variant === 'full') {
      return (
        <div className="inline-flex items-center gap-2 px-4 h-10 rounded-[12px] bg-secondary-container text-on-secondary-container border border-secondary/30 text-[13px] font-semibold">
          <Icon name="verified" filled className="text-[18px]" />
          <span>Installed on this device</span>
        </div>
      );
    }
    return null;
  }

  const handleClick = async () => {
    if (canPromptInstall) {
      const outcome = await promptInstall();
      if (outcome === 'accepted') {
        onStatus?.('ColorQuest Atlas installed on your device');
      }
      return;
    }
    setShowInstructions(true);
  };

  return (
    <>
      {variant === 'compact' ? (
        <button
          type="button"
          onClick={handleClick}
          title="Install ColorQuest Atlas"
          aria-label="Install app"
          className="inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-[12px] bg-surface-lowest text-ink border border-outline-variant hover:bg-surface text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Icon name="install_desktop" className="text-[18px]" />
          <span className="hidden lg:inline">Install</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-[12px] bg-secondary text-on-secondary hover:opacity-90 text-[14px] font-semibold transition-opacity"
        >
          <Icon name={isIOS ? 'ios_share' : 'install_desktop'} className="text-[18px]" />
          <span>Install App for Offline Painting</span>
        </button>
      )}

      {showInstructions && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-ink/45 backdrop-blur-xs"
          onClick={() => setShowInstructions(false)}
        >
          <div
            className="w-full max-w-md bg-surface-lowest border border-outline-variant rounded-[20px] p-6 studio-shadow flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-[14px] bg-primary text-on-primary flex items-center justify-center shrink-0">
                  <Icon name="install_mobile" className="text-[22px]" />
                </div>
                <div>
                  <h2 id="install-guide-title" className="font-headline text-[19px] font-semibold text-ink">
                    Install ColorQuest Atlas
                  </h2>
                  <p className="text-[13px] text-ink-muted">
                    Launch full-screen and keep canvases cached offline
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInstructions(false)}
                aria-label="Close install instructions"
                className="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:bg-surface hover:text-ink"
              >
                <Icon name="close" className="text-[18px]" />
              </button>
            </div>

            {isIOS ? (
              <ol className="flex flex-col gap-2.5 text-[14px] text-ink bg-surface-low border border-outline-variant rounded-[14px] p-4">
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-primary text-on-primary text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-primary text-on-primary text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>Scroll and choose <strong>Add to Home Screen</strong>.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-primary text-on-primary text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span>Tap <strong>Add</strong> to open ColorQuest Atlas as a standalone studio app.</span>
                </li>
              </ol>
            ) : (
              <div className="text-[14px] text-ink bg-surface-low border border-outline-variant rounded-[14px] p-4 flex flex-col gap-2">
                <p>
                  Open your browser&apos;s menu or address bar and choose{' '}
                  <strong>Install ColorQuest Atlas</strong> (or <strong>Add to Home Screen</strong>).
                </p>
                <p className="text-[13px] text-ink-muted">
                  Your saved artworks stay privately on this device and work even without an internet connection.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowInstructions(false)}
              className="w-full h-10 rounded-[12px] bg-primary text-on-primary text-[14px] font-semibold hover:bg-primary-container transition-colors"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
}
