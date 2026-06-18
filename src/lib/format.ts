// Display formatting helpers shared across the dashboard.
//
// Pricing is in Kuwaiti Dinar (KWD).  1 KWD = 1000 fils, so prices are
// rendered with 3 decimal places (e.g. 24.500 KWD).

const currency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'KWD',
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
})

export function formatPrice(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  return currency.format(value)
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  return new Intl.NumberFormat('en-US').format(value)
}

export function formatDimensions(
  l: number | null | undefined,
  w: number | null | undefined,
  h: number | null | undefined,
): string {
  const parts = [l, w, h].filter((v) => v !== null && v !== undefined && !Number.isNaN(v))
  if (parts.length === 0) return '—'
  return `${parts.join(' × ')} cm`
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return '—'
  const d = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatRelative(value: string | Date | null | undefined): string {
  if (!value) return '—'
  const d = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(d.getTime())) return '—'
  const diff = Date.now() - d.getTime()
  const sec = Math.round(diff / 1000)
  const min = Math.round(sec / 60)
  const hr = Math.round(min / 60)
  const day = Math.round(hr / 24)
  if (sec < 60) return 'just now'
  if (min < 60) return `${min}m ago`
  if (hr < 24) return `${hr}h ago`
  if (day < 30) return `${day}d ago`
  return formatDate(d)
}
