import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { Icon } from './Icon';

export function OfflineBanner() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-[95] inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-inverse text-on-inverse text-[12px] font-semibold shadow-md border border-outline/40 whitespace-nowrap"
    >
      <Icon name="cloud_off" className="text-[16px]" />
      <span>Offline mode — progress saves locally on this device</span>
    </div>
  );
}
