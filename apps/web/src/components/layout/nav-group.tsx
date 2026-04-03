'use client'

import { useState, useEffect, useCallback } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'

type NavGroupProps = {
  id: string
  label: string
  icon: React.ElementType
  collapsed: boolean          // sidebar icon-only mode
  children: React.ReactNode
}

export function NavGroup({ id, label, icon: Icon, collapsed, children }: NavGroupProps) {
  const storageKey = `kaizen-nav-group-${id}`

  const [open, setOpen] = useState(() => {
    if (typeof window === 'undefined') return true
    const stored = localStorage.getItem(storageKey)
    return stored === null ? true : stored === 'true'
  })

  const toggle = useCallback((val: boolean) => {
    setOpen(val)
    localStorage.setItem(storageKey, String(val))
  }, [storageKey])

  // When sidebar collapses to icon-only, groups visually hide labels but stay "open"
  // so expanding the sidebar again restores the previous state.
  if (collapsed) {
    return (
      <div className="px-1 py-1">
        <div className="h-px bg-border/40 mb-1" />
        {children}
      </div>
    )
  }

  return (
    <Collapsible open={open} onOpenChange={toggle} className="mb-1 border-t border-border/40 pt-1">
      <CollapsibleTrigger className="flex w-full items-center gap-2 px-3 pt-3 pb-1 group text-left">
        <Icon className="h-3.5 w-3.5 text-white shrink-0" />
        <span className="flex-1 text-[10px] font-bold uppercase tracking-widest text-white text-left">
          {label}
        </span>
        <ChevronDown
          className={cn(
            'h-3 w-3 text-white transition-transform duration-200',
            open ? 'rotate-0' : '-rotate-90',
          )}
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-0.5">
        {children}
      </CollapsibleContent>
    </Collapsible>
  )
}
