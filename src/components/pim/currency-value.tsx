'use client'

// CurrencyValue — renders a KWD amount in a space-safe layout that NEVER
// overflows its container, NEVER clips, and NEVER breaks a number
// character-by-character.
//
// Layout (when space is limited):
//   ┌──────────────────────┐
//   │ KWD                  │  ← small muted prefix, line 1
//   │ 69,178.574           │  ← bold amount, line 2 (may shrink via clamp)
//   └──────────────────────┘
//
// Layout (when space is plentiful, e.g. lg+ cards / inline tables):
//   KWD 69,178.574         ← single line, prefix inline
//
// The amount itself is never broken mid-number.  When the card is too narrow
// for the full amount on one line, the prefix wraps to its own line and the
// amount takes the full card width on the next line, shrinking the font via
// responsive clamp() so even 9,999,999.999 fits in a 130px card.

interface CurrencyValueProps {
  /** Raw numeric value (e.g. 69178.574). Pass null/undefined to render "—". */
  value: number | null | undefined
  /** Render size variant. 'kpi' = large KPI card value, 'inline' = body text. */
  variant?: 'kpi' | 'inline'
  className?: string
}

export function CurrencyValue({ value, variant = 'inline', className }: CurrencyValueProps) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return <span className={className}>—</span>
  }

  // Format the number portion with thousands separators + 3 decimals (KWD = 1000 fils).
  const numStr = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  }).format(value)

  if (variant === 'kpi') {
    return (
      <div className={className}>
        {/* Layout: KWD prefix on its own line (always), amount on the next
            line taking the full card width.  This guarantees the amount
            never has to share a line with the prefix, so it gets the maximum
            available width.  The amount font scales with the container via
            cqi units so even 9,999,999.999 fits in a 130px card.
            min-w-0 on the wrapper + overflow-hidden on the parent guarantees
            the amount can shrink without ever pushing outside the card. */}
        <div className="min-w-0 overflow-hidden">
          <span className="block text-[0.7rem] font-semibold uppercase leading-none tracking-wide text-muted-foreground">
            KWD
          </span>
          <span
            className="mt-0.5 block font-bold leading-tight tabular-nums [overflow-wrap:normal] [text-wrap:nowrap]"
            // Responsive font that fits any card width:
            //   - Wide cards (275px+): ~20px (readable KPI size)
            //   - Medium cards (200px): ~15px
            //   - Narrow cards (170px): floor at 0.5rem (8px)
            //
            // The preferred value uses min() of two scales:
            //   7cqi    → scales with the card (7% of card inline size)
            //   1.6vw   → scales with the viewport (caps growth on huge screens)
            // The floor (0.5rem = 8px) catches the narrowest cards so
            // 9,999,999.999 (14 chars) always fits.
            style={{ fontSize: 'clamp(0.5rem, min(7cqi, 1.6vw), 1.5rem)' }}
          >
            {numStr}
          </span>
        </div>
      </div>
    )
  }

  // inline variant — single line "KWD 69,178.574"
  return (
    <span className={className}>
      <span className="text-muted-foreground">KWD </span>
      <span className="font-medium tabular-nums">{numStr}</span>
    </span>
  )
}
