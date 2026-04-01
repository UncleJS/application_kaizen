import { fmtDateTime } from '@/lib/utils'
import { cn } from '@/lib/utils'

type TimestampCellProps = {
  value: string | Date | null | undefined
  className?: string
}

/** Renders a UTC ISO timestamp as YYYY-MM-DD HH:mm:ss in the user's local time. */
export function TimestampCell({ value, className }: TimestampCellProps) {
  return (
    <span className={cn('text-xs tabular-nums text-muted-foreground', className)}>
      {fmtDateTime(value)}
    </span>
  )
}
