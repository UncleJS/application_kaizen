'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAuth } from '@/lib/auth-context'
import { cn } from '@/lib/utils'
import { NavGroup } from '@/components/layout/nav-group'
import { Separator } from '@/components/ui/separator'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  LayoutDashboard,
  BarChart3,
  ClipboardList,
  CheckSquare,
  Search,
  Trash2,
  Zap,
  FileText,
  TrendingUp,
  CheckCircle2,
  GitBranch,
  BookOpen,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  BarChart2,
  Layers,
  Activity,
} from 'lucide-react'

// ─── Nav structure ────────────────────────────────────────────────────────────

type NavItem = { href: string; label: string; icon: React.ElementType }

const groups: { id: string; label: string; icon: React.ElementType; items: NavItem[] }[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: BarChart2,
    items: [
      { href: '/dashboard', label: 'Dashboard',  icon: LayoutDashboard },
      { href: '/stats',     label: 'Stats',       icon: BarChart3       },
    ],
  },
  {
    id: 'work',
    label: 'Work Items',
    icon: Layers,
    items: [
      { href: '/items',   label: 'Items',   icon: ClipboardList },
      { href: '/actions', label: 'Actions', icon: CheckSquare   },
    ],
  },
  {
    id: 'analysis',
    label: 'Analysis',
    icon: Search,
    items: [
      { href: '/rca',   label: 'Root Cause', icon: Search    },
      { href: '/waste', label: 'Waste',      icon: Trash2    },
      { href: '/a3',    label: 'A3 Reports', icon: FileText  },
    ],
  },
  {
    id: 'events',
    label: 'Events & Audits',
    icon: Zap,
    items: [
      { href: '/kaizen', label: 'Kaizen Events', icon: Zap         },
      { href: '/audit',  label: '5S Audits',     icon: CheckCircle2 },
    ],
  },
  {
    id: 'performance',
    label: 'Performance',
    icon: Activity,
    items: [
      { href: '/kpis', label: 'KPIs',         icon: TrendingUp },
      { href: '/vsm',  label: 'Value Stream', icon: GitBranch  },
    ],
  },
]

const guideItem: NavItem = { href: '/guide', label: 'TPS Guide', icon: BookOpen }

const STORAGE_KEY = 'kaizen-sidebar-collapsed'

// ─── Sidebar ──────────────────────────────────────────────────────────────────

type SidebarProps = {
  collapsed: boolean
  onToggle: () => void
}

export function Sidebar({ collapsed, onToggle }: SidebarProps) {
  const pathname = usePathname()
  const { logout } = useAuth()

  return (
    <aside
      className={cn(
        'flex flex-col shrink-0 border-r border-border/60 bg-card min-h-screen transition-all duration-200',
        collapsed ? 'w-14' : 'w-56',
      )}
    >
      {/* Brand + toggle */}
      <div className={cn(
        'flex items-center border-b border-border/60 h-14 px-3 gap-2',
        collapsed ? 'justify-center' : 'justify-between',
      )}>
        {!collapsed && (
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xl font-bold text-white">改善</span>
            <span className="text-sm font-semibold text-muted-foreground leading-tight truncate">Kaizen</span>
          </div>
        )}
        {collapsed && (
          <span className="text-xl font-bold text-white">改</span>
        )}
        <Button
          variant="ghost"
          size="icon"
          className={cn('h-7 w-7 text-muted-foreground hover:text-foreground shrink-0', collapsed && 'mx-auto')}
          onClick={onToggle}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed
            ? <PanelLeftOpen className="h-4 w-4" />
            : <PanelLeftClose className="h-4 w-4" />
          }
        </Button>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-2 px-1.5 space-y-0.5">
        {groups.map(group => (
          <NavGroup
            key={group.id}
            id={group.id}
            label={group.label}
            icon={group.icon}
            collapsed={collapsed}
          >
            {group.items.map(item => (
              <NavLink key={item.href} item={item} pathname={pathname} collapsed={collapsed} />
            ))}
          </NavGroup>
        ))}

        <div className="px-1.5 py-2">
          <Separator />
        </div>

        <NavLink item={guideItem} pathname={pathname} collapsed={collapsed} />
      </nav>

      {/* Sign out */}
      <div className="px-1.5 py-3 border-t border-border/60">
        {collapsed
          ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="w-full h-9 text-muted-foreground hover:text-foreground"
                  onClick={() => logout()}
                >
                  <LogOut className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">Sign out</TooltipContent>
            </Tooltip>
          )
          : (
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start gap-2 text-muted-foreground hover:text-foreground"
              onClick={() => logout()}
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </Button>
          )
        }
      </div>
    </aside>
  )
}

// ─── NavLink ─────────────────────────────────────────────────────────────────

function NavLink({
  item,
  pathname,
  collapsed,
}: {
  item: NavItem
  pathname: string
  collapsed: boolean
}) {
  const active = pathname === item.href || pathname.startsWith(item.href + '/')

  const linkClass = cn(
    'flex items-center gap-2.5 px-2.5 py-2 rounded-md text-sm font-medium transition-colors relative',
    active
      ? 'bg-primary/10 text-primary border-l-2 border-primary pl-[calc(0.625rem-2px)]'
      : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground border-l-2 border-transparent pl-[calc(0.625rem-2px)]',
    collapsed && 'justify-center px-0 pl-0',
  )

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Link href={item.href} className={cn(
            'flex items-center justify-center w-9 h-9 mx-auto rounded-md transition-colors',
            active
              ? 'bg-primary/10 text-primary'
              : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
          )}>
            <item.icon className="h-4 w-4 shrink-0" />
          </Link>
        </TooltipTrigger>
        <TooltipContent side="right">{item.label}</TooltipContent>
      </Tooltip>
    )
  }

  return (
    <Link href={item.href} className={linkClass}>
      <item.icon className="h-4 w-4 shrink-0" />
      <span className="flex-1 truncate">{item.label}</span>
    </Link>
  )
}

// ─── useSidebarCollapsed hook (exported for layout) ──────────────────────────

export function useSidebarCollapsed() {
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false
    return localStorage.getItem(STORAGE_KEY) === 'true'
  })

  const toggle = () => {
    setCollapsed(c => {
      const next = !c
      localStorage.setItem(STORAGE_KEY, String(next))
      return next
    })
  }

  return { collapsed, toggle }
}
