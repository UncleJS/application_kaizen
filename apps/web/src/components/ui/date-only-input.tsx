'use client'

/**
 * DateOnlyInput — enforces yyyy-mm-dd display regardless of browser locale.
 *
 * Native <input type="date"> shows dates in the OS locale format (mm/dd/yyyy,
 * dd/mm/yyyy, etc.). This component uses the transparent-overlay technique to
 * always render the value as yyyy-mm-dd.
 */

import { useId } from 'react'
import { cn } from '@/lib/utils'

interface DateOnlyInputProps {
  value: string
  onChange: (value: string) => void
  id?: string
  name?: string
  disabled?: boolean
  required?: boolean
  className?: string
}

export function DateOnlyInput({
  value,
  onChange,
  id,
  name,
  disabled,
  required,
  className,
}: DateOnlyInputProps) {
  const autoId = useId()
  const inputId = id ?? autoId

  return (
    <div className={cn('relative', className)}>
      {/* Overlay — always shows yyyy-mm-dd */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center rounded-md border border-transparent px-3 font-mono text-sm"
      >
        <span className={value ? 'text-foreground' : 'text-muted-foreground'}>
          {value || 'yyyy-mm-dd'}
        </span>
      </div>

      {/* Native input — text is transparent so the overlay shows instead */}
      <input
        id={inputId}
        name={name}
        type="date"
        lang="en-CA"
        value={value}
        disabled={disabled}
        required={required}
        onChange={e => onChange(e.target.value)}
        className={cn(
          // Match shadcn Input appearance
          'flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm',
          'transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
          'disabled:cursor-not-allowed disabled:opacity-50',
          // Hide native date text — overlay handles display.
          // color:transparent alone is NOT enough: when the user clicks the field,
          // webkit renders individual date segments (dd/mm/yyyy) via pseudo-elements
          // that bypass the parent color. All segment pseudo-elements must also be
          // transparent, otherwise the native locale format bleeds through on focus.
          '[color:transparent] [caret-color:transparent]',
          '[&::-webkit-datetime-edit-fields-wrapper]:[color:transparent]',
          '[&::-webkit-datetime-edit-text]:[color:transparent]',
          '[&::-webkit-datetime-edit-month-field]:[color:transparent]',
          '[&::-webkit-datetime-edit-day-field]:[color:transparent]',
          '[&::-webkit-datetime-edit-year-field]:[color:transparent]',
        )}
      />
    </div>
  )
}
