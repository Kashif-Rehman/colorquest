import { useEffect } from 'react';
import { PaletteDef, SceneDef } from '../types';
import { MAP_DESIGN_IDS } from '../data/scenes';
import { Icon } from './Icon';

interface CompletionAwardModalProps {
  scene: SceneDef;
  palette: PaletteDef;
  artworkDataUrl: string | null;
  totalRegions: number;
  nextStageScene: SceneDef | null;
  onClose: () => void;
  onAllMaps: () => void;
  onNextStage: (sceneId: SceneDef['id']) => void;
  onExportPng: (tier: '4k' | '8k') => void;
  onReplay: () => void;
}

const CONFETTI_PIECES = [
  { left: '8%', delay: '0s', color: '#E07A5F', size: 8 },
  { left: '18%', delay: '0.15s', color: '#F2CC8F', size: 10 },
  { left: '29%', delay: '0.05s', color: '#81B29A', size: 7 },
  { left: '42%', delay: '0.2s', color: '#A13516', size: 9 },
  { left: '55%', delay: '0.1s', color: '#0B6B50', size: 8 },
  { left: '66%', delay: '0.25s', color: '#F4A261', size: 10 },
  { left: '78%', delay: '0.08s', color: '#E9C46A', size: 7 },
  { left: '89%', delay: '0.18s', color: '#2A9D8F', size: 9 },
  { left: '14%', delay: '0.35s', color: '#F4A261', size: 7 },
  { left: '36%', delay: '0.4s', color: '#2A9D8F', size: 8 },
  { left: '61%', delay: '0.32s', color: '#E07A5F', size: 8 },
  { left: '83%', delay: '0.38s', color: '#F2CC8F', size: 9 },
];

export function CompletionAwardModal({
  scene,
  palette,
  artworkDataUrl,
  totalRegions,
  nextStageScene,
  onClose,
  onAllMaps,
  onNextStage,
  onExportPng,
  onReplay,
}: CompletionAwardModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const previewSrc = artworkDataUrl || scene.previewImage || '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="award-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#14130F]/72 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Subtle celebratory confetti burst */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-48 overflow-hidden">
        {CONFETTI_PIECES.map((c, idx) => (
          <span
            key={idx}
            style={{
              left: c.left,
              top: '12%',
              width: `${c.size}px`,
              height: `${c.size}px`,
              backgroundColor: c.color,
              animationDelay: c.delay,
            }}
            className={`absolute award-confetti ${idx % 2 === 0 ? 'rounded-full' : 'rounded-[2px]'}`}
          />
        ))}
      </div>

      {/* Award Card */}
      <div className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto award-pop bg-surface-lowest border border-outline-variant rounded-[24px] p-4 sm:p-6 studio-shadow flex flex-col items-center gap-4">
        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Keep viewing finished painting"
          className="absolute top-3 right-3 w-9 h-9 rounded-full flex items-center justify-center bg-surface-low text-ink-muted hover:text-ink hover:bg-surface border border-outline-variant transition-colors"
        >
          <Icon name="close" className="text-[19px]" />
        </button>

        {/* Trophy Header */}
        <div className="flex flex-col items-center text-center gap-1 pt-1">
          <div className="w-12 h-12 rounded-full bg-[#FEF3C7] text-[#B45309] border border-[#F59E0B]/50 flex items-center justify-center shadow-xs mb-1">
            <Icon name="emoji_events" filled className="text-[28px]" />
          </div>
          <span className="text-[11px] font-mono font-semibold uppercase tracking-widest text-secondary">
            {scene.chapterNumber
              ? `Chapter ${scene.chapterNumber} Restored`
              : MAP_DESIGN_IDS.includes(scene.id)
              ? `Stage ${MAP_DESIGN_IDS.indexOf(scene.id) + 1} Award Unlocked`
              : 'Masterpiece Award'}
          </span>
          <h2
            id="award-modal-title"
            className="font-headline text-[22px] sm:text-[26px] font-bold text-ink leading-tight px-6"
          >
            {scene.title}
          </h2>
          <p className="text-[13px] text-ink-muted">
            {totalRegions} regions · {palette.name} · 100% Complete
          </p>
        </div>

        {/* Full Framed Completed Artwork */}
        {previewSrc && (
          <div className="w-full rounded-[16px] overflow-hidden border-[3px] border-[#DFC0B8] bg-[#FAF6EE] shadow-md aspect-[16/9]">
            <img
              src={previewSrc}
              alt={`${scene.title} completed painting`}
              className="w-full h-full object-contain block"
            />
          </div>
        )}

        {/* Primary Actions */}
        <div className="w-full flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
          {nextStageScene ? (
            <button
              type="button"
              onClick={() => onNextStage(nextStageScene.id)}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-primary text-on-primary text-[14px] font-semibold hover:bg-primary-container active:scale-95 transition-all"
            >
              <span>
                {nextStageScene.chapterNumber
                  ? `Next: Chapter ${nextStageScene.chapterNumber}`
                  : MAP_DESIGN_IDS.includes(nextStageScene.id)
                  ? `Next: Stage ${MAP_DESIGN_IDS.indexOf(nextStageScene.id) + 1}`
                  : 'Next Artwork'}
              </span>
              <Icon name="arrow_forward" className="text-[18px]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onAllMaps}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-primary text-on-primary text-[14px] font-semibold hover:bg-primary-container active:scale-95 transition-all"
            >
              <Icon name="grid_view" className="text-[18px]" />
              <span>Explore Gallery</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onExportPng('4k')}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 h-11 px-5 rounded-full bg-secondary-container text-on-secondary-container border border-secondary/30 text-[14px] font-semibold hover:opacity-90 active:scale-95 transition-all"
          >
            <Icon name="download" className="text-[18px]" />
            <span>Save 4K PNG</span>
          </button>

          <button
            type="button"
            onClick={() => onExportPng('8k')}
            className="hidden sm:inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-full bg-surface-low text-ink border border-outline-variant text-[13px] font-semibold hover:bg-surface active:scale-95 transition-all"
          >
            <span>8K</span>
          </button>
        </div>

        {/* Subtle Secondary Links */}
        <div className="flex items-center justify-center gap-4 text-[12.5px] font-semibold text-ink-muted">
          <button type="button" onClick={onAllMaps} className="hover:text-ink transition-colors">
            All Maps
          </button>
          <span aria-hidden="true" className="text-outline-variant">·</span>
          <button type="button" onClick={onClose} className="hover:text-ink transition-colors">
            Keep Viewing
          </button>
          <span aria-hidden="true" className="text-outline-variant">·</span>
          <button type="button" onClick={onReplay} className="hover:text-primary transition-colors">
            Repaint
          </button>
        </div>
      </div>
    </div>
  );
}
