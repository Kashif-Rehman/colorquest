import { Icon } from './Icon';

interface AppToastProps {
  message: string | null;
}

export function AppToast({ message }: AppToastProps) {
  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[95] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-inverse text-on-inverse text-[13px] font-semibold shadow-lg pointer-events-none whitespace-nowrap"
    >
      <Icon name="check_circle" filled className="text-[17px]" />
      <span>{message}</span>
    </div>
  );
}
