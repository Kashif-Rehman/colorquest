import { useEffect } from 'react';
import { Icon } from './Icon';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: '+ / =', label: 'Zoom in smoothly (up to 1200%)' },
  { keys: '-', label: 'Zoom out' },
  { keys: '0', label: 'Reset zoom to fit full canvas' },
  { keys: 'U', label: 'Undo last painted or erased region' },
  { keys: 'H', label: 'Highlight remaining areas for active number' },
  { keys: 'R', label: 'Peek full-color reference artwork' },
  { keys: 'F', label: 'Switch to Fill tool' },
  { keys: 'E', label: 'Switch to Eraser tool' },
  { keys: 'Esc', label: 'Close open menus or dialogs' },
];

export function HelpModal({ open, onClose }: HelpModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-ink/45 backdrop-blur-xs overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-surface-lowest border border-outline-variant rounded-[20px] p-6 studio-shadow flex flex-col gap-5 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[12px] bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0">
              <Icon name="help" className="text-[22px]" />
            </div>
            <div>
              <h2 id="help-modal-title" className="font-headline text-[20px] font-semibold text-ink">
                Studio Guide &amp; Shortcuts
              </h2>
              <p className="text-[13px] text-ink-muted">
                Tips for crisp 4K painting, zoom gestures, and 8K downloads
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:bg-surface hover:text-ink"
          >
            <Icon name="close" className="text-[18px]" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[13px]">
          <div className="p-3.5 rounded-[12px] bg-surface-low border border-outline-variant flex flex-col gap-1">
            <span className="font-semibold text-ink inline-flex items-center gap-1.5">
              <Icon name="pinch" className="text-[17px] text-primary" />
              Touch &amp; Mouse Zoom
            </span>
            <p className="text-ink-muted leading-snug">
              Scroll wheel or pinch to zoom up to 1200%. Drag to pan across fine details; tap Fill to cover the full screen.
            </p>
          </div>
          <div className="p-3.5 rounded-[12px] bg-surface-low border border-outline-variant flex flex-col gap-1">
            <span className="font-semibold text-ink inline-flex items-center gap-1.5">
              <Icon name="palette" className="text-[17px] text-secondary" />
              1–60 Smart Swatches
            </span>
            <p className="text-ink-muted leading-snug">
              Each color disappears from the bottom bar once every matching region is filled so you see only what remains.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="font-headline text-[14px] font-semibold text-ink uppercase tracking-wide text-ink-muted">
            Keyboard Shortcuts (Studio)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {SHORTCUTS.map((item) => (
              <div
                key={item.keys}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] bg-surface-low border border-outline-variant/70"
              >
                <span className="text-[12.5px] text-ink">{item.label}</span>
                <kbd className="shrink-0 px-2 py-0.5 rounded-[6px] bg-surface-lowest border border-outline-variant font-mono text-[11px] font-semibold text-ink">
                  {item.keys}
                </kbd>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-outline-variant">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-5 rounded-[10px] bg-primary text-on-primary text-[13px] font-semibold hover:bg-primary-container transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
