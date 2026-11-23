/**
 * DateTimeInput — combined date + time input matching the project standard.
 *
 *   yyyy-MM-dd HH:mm:ss   (matches MariaDB DATETIME; stored UTC; displayed local)
 *
 * Layout:
 *   [ yyyy-mm-dd ][📅]   [ HH:mm:ss ▼ ]
 *                            │
 *                            ▼
 *                   Hour grid   (6 × 4, all 24 hours)
 *                   Minute grid (4 × 3, 5-minute increments)
 *                   Second grid (4 × 3, 5-second increments) — optional
 *
 * The visible date field is type="text" (never type="date" or
 * type="datetime-local") so the browser cannot impose locale-based segment
 * order on keyboard input. See skill ui-date-inputs for the full contract.
 */

import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { useFieldId } from '@/components/shared/field'
import { DateOnlyInput } from './date-only-input'

interface DateTimeInputProps {
  /** Combined value: 'yyyy-MM-dd HH:mm:ss' (or 'yyyy-MM-dd HH:mm' if showSeconds is false). Empty string = no value. */
  value: string
  onChange: (value: string) => void
  /** Render the seconds matrix grid + accept HH:mm:ss. Default true. */
  showSeconds?: boolean
  id?: string
  name?: string
  disabled?: boolean
  required?: boolean
  className?: string
}

interface DateTimeParts {
  date: string  // yyyy-MM-dd or ''
  hour: string  // HH      or ''
  min:  string  // mm      or ''
  sec:  string  // ss      or ''
}

const HOURS   = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'))
const SECONDS = MINUTES

function splitParts(combined: string, showSeconds: boolean): DateTimeParts {
  if (!combined) return { date: '', hour: '', min: '', sec: '' }
  const [date = '', time = ''] = combined.split(' ')
  const [hour = '', min = '', sec = ''] = time.split(':')
  return {
    date,
    hour: /^\d{2}$/.test(hour) ? hour : '',
    min:  /^\d{2}$/.test(min)  ? min  : '',
    sec:  showSeconds ? (/^\d{2}$/.test(sec) ? sec : '') : '',
  }
}

function joinParts(parts: DateTimeParts, showSeconds: boolean): string {
  if (!parts.date) return ''
  const h = parts.hour || '00'
  const m = parts.min  || '00'
  if (!showSeconds) return `${parts.date} ${h}:${m}`
  const s = parts.sec || '00'
  return `${parts.date} ${h}:${m}:${s}`
}

function sanitizeTimeText(raw: string, showSeconds: boolean): string {
  // Strip everything except digits, then re-insert colons at 2 / 5.
  const digits = raw.replace(/\D/g, '').slice(0, showSeconds ? 6 : 4)
  if (digits.length <= 2) return digits
  if (digits.length <= 4) return `${digits.slice(0, 2)}:${digits.slice(2)}`
  return `${digits.slice(0, 2)}:${digits.slice(2, 4)}:${digits.slice(4)}`
}

export function DateTimeInput({
  value,
  onChange,
  showSeconds = true,
  id,
  name,
  disabled,
  required,
  className,
}: DateTimeInputProps) {
  const [open, setOpen] = useState(false)
  const dateId = useFieldId(id)
  const parts = splitParts(value, showSeconds)

  // Local text state for the time input so partial typing (e.g. "1") is
  // shown to the user without immediately serializing back to value.
  const [timeText, setTimeText] = useState<string>(() => {
    const segs = [parts.hour, parts.min, showSeconds ? parts.sec : null].filter(Boolean)
    return segs.length > 0 ? segs.join(':') : ''
  })

  useEffect(() => {
    const segs = [parts.hour, parts.min, showSeconds ? parts.sec : null].filter(Boolean) as string[]
    setTimeText(segs.length > 0 ? segs.join(':') : '')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, showSeconds])

  function commitDate(date: string) {
    onChange(joinParts({ ...parts, date }, showSeconds))
  }

  function commitParts(next: Partial<DateTimeParts>) {
    onChange(joinParts({ ...parts, ...next }, showSeconds))
  }

  function handleTimeTextChange(raw: string) {
    const cleaned = sanitizeTimeText(raw, showSeconds)
    setTimeText(cleaned)
    const re = showSeconds ? /^(\d{2}):(\d{2}):(\d{2})$/ : /^(\d{2}):(\d{2})$/
    const m = re.exec(cleaned)
    if (m) {
      commitParts({
        hour: m[1],
        min:  m[2],
        sec:  showSeconds ? m[3] : '',
      })
    }
  }

  const triggerRef = useRef<HTMLButtonElement>(null)

  return (
    <div className={cn('flex w-full gap-2', className)}>
      <DateOnlyInput
        value={parts.date}
        onChange={commitDate}
        id={dateId}
        name={name ? `${name}_date` : undefined}
        disabled={disabled}
        required={required}
        className="flex-1"
      />
      <div className="relative flex">
        <input
          name={name ? `${name}_time` : undefined}
          type="text"
          inputMode="numeric"
          placeholder={showSeconds ? 'HH:mm:ss' : 'HH:mm'}
          pattern={showSeconds ? '\\d{2}:\\d{2}:\\d{2}' : '\\d{2}:\\d{2}'}
          maxLength={showSeconds ? 8 : 5}
          value={timeText}
          disabled={disabled}
          aria-label="Time"
          onChange={(e) => handleTimeTextChange(e.target.value)}
          className={cn(
            'flex h-9 w-28 rounded-md rounded-r-none border border-input border-r-0 bg-transparent px-3 py-1 font-mono text-sm shadow-sm',
            'transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
            'placeholder:text-muted-foreground',
            'disabled:cursor-not-allowed disabled:opacity-50',
          )}
        />
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger
            asChild
            disabled={disabled}
          >
            <button
              ref={triggerRef}
              type="button"
              aria-label="Open time picker"
              className={cn(
                'flex h-9 items-center justify-center rounded-md rounded-l-none border border-input bg-transparent px-2 shadow-sm',
                'hover:bg-accent transition-colors',
                'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
                'disabled:cursor-not-allowed disabled:opacity-50',
              )}
            >
              <ChevronDown className="h-4 w-4 text-foreground" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-auto p-3 space-y-3">
            <MatrixGrid
              label="Hour"
              options={HOURS}
              columns={6}
              selected={parts.hour}
              onSelect={(h) => commitParts({ hour: h })}
            />
            <MatrixGrid
              label="Minute"
              options={MINUTES}
              columns={4}
              selected={parts.min}
              onSelect={(m) => commitParts({ min: m })}
            />
            {showSeconds && (
              <MatrixGrid
                label="Second"
                options={SECONDS}
                columns={4}
                selected={parts.sec}
                onSelect={(s) => commitParts({ sec: s })}
              />
            )}
          </PopoverContent>
        </Popover>
      </div>
    </div>
  )
}

// ─── Matrix grid sub-component ───────────────────────────────────────────────
interface MatrixGridProps {
  label:    string
  options:  string[]
  columns:  number
  selected: string
  onSelect: (value: string) => void
}

function MatrixGrid({ label, options, columns, selected, onSelect }: MatrixGridProps) {
  return (
    <div>
      <div className="mb-1 text-xs font-medium text-muted-foreground">{label}</div>
      <div
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(2.25rem, 1fr))` }}
        role="grid"
        aria-label={label}
      >
        {options.map((opt) => {
          const isSelected = opt === selected
          return (
            <button
              key={opt}
              type="button"
              onClick={() => onSelect(opt)}
              aria-pressed={isSelected}
              className={cn(
                'h-8 rounded-md font-mono text-sm transition-colors',
                'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
                isSelected
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-transparent text-foreground hover:bg-accent',
              )}
            >
              {opt}
            </button>
          )
        })}
      </div>
    </div>
  )
}
