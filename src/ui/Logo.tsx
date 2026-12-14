import { cn } from '@/lib/cn'

/** Official BOX TO BOX logo (concept A, pitch mark) + wordmark. Keep in sync with public/favicon.svg. */
export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <svg viewBox="0 0 512 512" className="size-8 shrink-0" aria-hidden="true">
        <rect width="512" height="512" rx="112" fill="#0F172A" />
        <g fill="none" stroke="#22C55E" strokeWidth="24" strokeLinejoin="round">
          <rect x="76" y="140" width="360" height="232" rx="12" />
          <path d="M256 140v232" />
          <rect x="76" y="200" width="72" height="112" />
          <rect x="364" y="200" width="72" height="112" />
        </g>
      </svg>
      {!compact && <span className="text-lg font-extrabold tracking-[0.12em] whitespace-nowrap">BOX TO BOX</span>}
    </span>
  )
}
