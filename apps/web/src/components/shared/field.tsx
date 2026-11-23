import { createContext, useContext, useId } from 'react'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

/**
 * The id a <Field> gives its control. Input, Textarea, SelectTrigger,
 * DateOnlyInput and DateTimeInput use it as their default `id`, so the
 * field's <Label htmlFor> points at the control without wiring ids by hand.
 */
export const FieldIdContext = createContext<string | undefined>(undefined)

export function useFieldId(explicit?: string): string | undefined {
  const fromField = useContext(FieldIdContext)
  return explicit ?? fromField
}

export function Field({
  label,
  children,
  id,
  className,
  labelClassName,
}: {
  label:      React.ReactNode
  children:   React.ReactNode
  /** Override the generated control id. */
  id?:        string
  className?: string
  labelClassName?: string
}) {
  const generated = useId()
  const controlId = id ?? `field-${generated.replace(/:/g, '')}`
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={controlId} className={labelClassName}>{label}</Label>
      <FieldIdContext.Provider value={controlId}>
        {children}
      </FieldIdContext.Provider>
    </div>
  )
}
