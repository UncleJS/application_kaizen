'use client'

/**
 * DateOnlyInput — text input with yyyy-mm-dd mask + popover calendar picker.
 *
 * Uses type="text" (NOT type="date") so the browser never imposes locale-based
 * segment order on keyboard input. The calendar popover is provided for
 * click-to-pick convenience.
 */

import { useState } from 'react'
import { format, parse, isValid } from 'date-fns'
import { CalendarIcon } from 'lucide-react'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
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
  const [open, setOpen] = useState(false)

  // Parse yyyy-mm-dd string to Date for the calendar
  const selectedDate = value && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? parse(value, 'yyyy-MM-dd', new Date())
    : undefined
  const calendarDate = selectedDate && isValid(selectedDate) ? selectedDate : undefined

  function handleTextChange(e: React.ChangeEvent<HTMLInputElement>) {
    let raw = e.target.value
    raw = raw.replace(/[^\d-]/g, '')
    if (raw.length > 4 && raw[4] !== '-') raw = raw.slice(0, 4) + '-' + raw.slice(4)
    if (raw.length > 7 && raw[7] !== '-') raw = raw.slice(0, 7) + '-' + raw.slice(7)
    raw = raw.slice(0, 10)
    onChange(raw)
  }

  function handleCalendarSelect(date: Date | undefined) {
    if (date) {
      onChange(format(date, 'yyyy-MM-dd'))
    }
    setOpen(false)
  }

  return (
    <div className={cn('relative flex', className)}>
      <input
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        placeholder="yyyy-mm-dd"
        pattern="\d{4}-\d{2}-\d{2}"
        value={value}
        disabled={disabled}
        required={required}
        onChange={handleTextChange}
        className={cn(
          'flex h-9 w-full rounded-md rounded-r-none border border-input border-r-0 bg-transparent px-3 py-1 font-mono text-sm shadow-sm',
          'transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
          'placeholder:text-muted-foreground',
          'disabled:cursor-not-allowed disabled:opacity-50',
        )}
      />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          disabled={disabled}
          className={cn(
            'flex h-9 items-center justify-center rounded-md rounded-l-none border border-input bg-transparent px-2 shadow-sm',
            'hover:bg-accent transition-colors',
            'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
            'disabled:cursor-not-allowed disabled:opacity-50',
          )}
          type="button"
        >
          <CalendarIcon className="h-4 w-4 text-muted-foreground" />
        </PopoverTrigger>
        <PopoverContent align="end" className="w-auto p-0">
          <Calendar
            mode="single"
            selected={calendarDate}
            onSelect={handleCalendarSelect}
            defaultMonth={calendarDate}
            initialFocus
          />
        </PopoverContent>
      </Popover>
    </div>
  )
}
