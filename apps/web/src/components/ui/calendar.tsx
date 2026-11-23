import * as React from 'react'
import { DayPicker } from 'react-day-picker'
import { cn } from '@/lib/utils'
import { formatLocalMonth } from '@/lib/dates'
import { ChevronLeft, ChevronRight } from 'lucide-react'

export type CalendarProps = React.ComponentProps<typeof DayPicker>

export function Calendar({ className, classNames, showOutsideDays = true, ...props }: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      // Month caption as yyyy-MM, not the locale's "November 2026".
      formatters={{ formatCaption: (month: Date) => formatLocalMonth(month), ...props.formatters }}
      className={cn('p-3', className)}
      classNames={{
        months:          'flex flex-col sm:flex-row gap-2',
        month:           'flex flex-col gap-4',
        month_caption:   'flex justify-center pt-1 relative items-center w-full',
        caption_label:   'text-sm font-medium',
        nav:             'flex items-center gap-1',
        button_previous: cn(
          'absolute left-1 h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100',
          'inline-flex items-center justify-center rounded-md border border-input hover:bg-accent',
        ),
        button_next: cn(
          'absolute right-1 h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100',
          'inline-flex items-center justify-center rounded-md border border-input hover:bg-accent',
        ),
        month_grid:      'w-full border-collapse',
        weekdays:        'flex',
        weekday:         'text-foreground rounded-md w-8 font-normal text-[0.8rem] text-center',
        week:            'flex w-full mt-2',
        day:             'relative p-0 text-center text-sm',
        day_button:      cn(
          'h-8 w-8 p-0 font-normal rounded-md hover:bg-accent hover:text-accent-foreground',
          'inline-flex items-center justify-center',
          'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
        ),
        selected:        '[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary [&>button]:hover:text-primary-foreground',
        today:           '[&>button]:border [&>button]:border-primary/50',
        outside:         'text-foreground opacity-50',
        disabled:        'text-foreground opacity-50',
        range_middle:    '[&>button]:bg-accent [&>button]:text-accent-foreground [&>button]:rounded-none',
        hidden:          'invisible',
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === 'left'
            ? <ChevronLeft className="h-4 w-4" />
            : <ChevronRight className="h-4 w-4" />,
      }}
      {...props}
    />
  )
}
