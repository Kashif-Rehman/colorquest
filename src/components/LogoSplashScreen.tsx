import { useEffect, useState } from 'react';

interface LogoSplashScreenProps {
  onDone: () => void;
}

export function LogoSplashScreen({ onDone }: LogoSplashScreenProps) {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFading(true), 1050);
    const doneTimer = window.setTimeout(onDone, 1450);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onDone]);

  useEffect(() => {
    const dismiss = () => {
      setFading(true);
      window.setTimeout(onDone, 220);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') dismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDone]);

  const handleClick = () => {
    setFading(true);
    window.setTimeout(onDone, 220);
  };

  return (
    <div
      role="presentation"
      onClick={handleClick}
      className={`fixed inset-0 z-[100] bg-bg flex flex-col items-center justify-center p-6 select-none cursor-pointer transition-opacity duration-400 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center gap-5">
        <div className="relative">
          <img
            src="/icon-logo.png"
            alt="ColorQuest Atlas logo"
            className="w-28 h-28 sm:w-32 sm:h-32 rounded-[28px] object-cover shadow-xl border border-outline-variant/40"
          />
        </div>
        <div className="flex flex-col items-center gap-1.5 text-center">
          <span className="font-headline text-[30px] sm:text-[34px] font-semibold tracking-tight text-ink leading-none">
            ColorQuest Atlas
          </span>
          <span className="text-[12px] font-semibold uppercase tracking-[0.22em] text-ink-muted">
            Paint by Numbers
          </span>
        </div>
        <div className="w-32 h-1 rounded-full bg-surface-variant overflow-hidden mt-1">
          <div className="h-full bg-primary rounded-full animate-pulse w-2/3 mx-auto" />
        </div>
      </div>
    </div>
  );
}
