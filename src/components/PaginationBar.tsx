import { Icon } from './Icon';

interface PaginationBarProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  itemLabel?: string;
  compact?: boolean;
}

function getVisiblePages(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push('ellipsis');

  pages.push(total);
  return pages;
}

export function PaginationBar({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
  itemLabel = 'items',
  compact = false,
}: PaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalPages <= 1) return null;

  const safePage = Math.max(1, Math.min(totalPages, currentPage));
  const startIdx = (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);

  const go = (page: number) => {
    const next = Math.max(1, Math.min(totalPages, page));
    if (next !== safePage) onPageChange(next);
  };

  if (compact) {
    return (
      <div className="inline-flex items-center gap-1.5 shrink-0">
        <span className="font-mono text-[11px] text-ink-muted tabular-nums whitespace-nowrap">
          {startIdx}–{endIdx} / {totalItems}
        </span>
        <button
          type="button"
          onClick={() => go(safePage - 1)}
          disabled={safePage <= 1}
          aria-label="Previous page"
          className="w-7 h-7 rounded-full inline-flex items-center justify-center bg-surface-low border border-outline-variant text-ink hover:bg-surface disabled:opacity-35 disabled:pointer-events-none transition-colors"
        >
          <Icon name="chevron_left" className="text-[17px]" />
        </button>
        <button
          type="button"
          onClick={() => go(safePage + 1)}
          disabled={safePage >= totalPages}
          aria-label="Next page"
          className="w-7 h-7 rounded-full inline-flex items-center justify-center bg-surface-low border border-outline-variant text-ink hover:bg-surface disabled:opacity-35 disabled:pointer-events-none transition-colors"
        >
          <Icon name="chevron_right" className="text-[17px]" />
        </button>
      </div>
    );
  }

  const visiblePages = getVisiblePages(safePage, totalPages);

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-wrap items-center justify-between gap-3 pt-2"
    >
      <span className="text-[12.5px] font-medium text-ink-muted tabular-nums">
        Showing <span className="text-ink font-semibold">{startIdx}–{endIdx}</span> of{' '}
        <span className="text-ink font-semibold">{totalItems}</span> {itemLabel}
      </span>

      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => go(safePage - 1)}
          disabled={safePage <= 1}
          aria-label="Previous page"
          className="inline-flex items-center justify-center gap-1 h-9 px-2.5 sm:px-3 rounded-full bg-surface-lowest border border-outline-variant text-[12.5px] font-semibold text-ink hover:bg-surface disabled:opacity-35 disabled:pointer-events-none transition-colors"
        >
          <Icon name="chevron_left" className="text-[18px]" />
          <span className="hidden sm:inline">Prev</span>
        </button>

        {/* Compact numeric pill on narrow mobile screens */}
        <span className="sm:hidden px-2.5 font-mono text-[12px] font-semibold text-ink tabular-nums">
          {safePage} / {totalPages}
        </span>

        {/* Full numbered buttons on tablet & desktop */}
        <div className="hidden sm:inline-flex items-center gap-1">
          {visiblePages.map((entry, idx) =>
            entry === 'ellipsis' ? (
              <span
                key={`e-${idx}`}
                className="w-8 h-9 inline-flex items-center justify-center text-ink-muted text-[12.5px] select-none"
                aria-hidden="true"
              >
                …
              </span>
            ) : (
              <button
                key={entry}
                type="button"
                onClick={() => go(entry)}
                aria-current={entry === safePage ? 'page' : undefined}
                aria-label={`Page ${entry}`}
                className={`min-w-[36px] h-9 px-2 rounded-full text-[12.5px] font-semibold tabular-nums transition-colors ${
                  entry === safePage
                    ? 'bg-primary text-on-primary border border-primary'
                    : 'bg-surface-lowest text-ink border border-outline-variant hover:bg-surface'
                }`}
              >
                {entry}
              </button>
            )
          )}
        </div>

        <button
          type="button"
          onClick={() => go(safePage + 1)}
          disabled={safePage >= totalPages}
          aria-label="Next page"
          className="inline-flex items-center justify-center gap-1 h-9 px-2.5 sm:px-3 rounded-full bg-surface-lowest border border-outline-variant text-[12.5px] font-semibold text-ink hover:bg-surface disabled:opacity-35 disabled:pointer-events-none transition-colors"
        >
          <span className="hidden sm:inline">Next</span>
          <Icon name="chevron_right" className="text-[18px]" />
        </button>
      </div>
    </nav>
  );
}
