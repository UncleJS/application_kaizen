import { useState, useCallback } from 'react'
import { useAuth } from '@/lib/auth-context'
import { hasRole } from '@/lib/utils'
import { cn } from '@/lib/utils'
import { roleLabel } from '@/lib/roles'
import { readNavGroupState, writeNavGroupState } from '@/lib/nav-state'
import { NavGroup } from '@/components/layout/nav-group'
import { Separator } from '@/components/ui/separator'
import { ThemeToggle } from './theme-toggle'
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
  BookMarked,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronsUp,
  BarChart2,
  Layers,
  Activity,
  Settings,
  Users,
  Building2,
  User,
  MapPin,
  UsersRound,
} from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'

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
      { href: '/items',    label: 'Items',    icon: ClipboardList },
      { href: '/actions',  label: 'Actions',  icon: CheckSquare   },
      { href: '/benefits', label: 'Benefits', icon: BarChart3    },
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

const guideItem:    NavItem = { href: '/guide',    label: 'TPS Guide', icon: BookOpen   }
const glossaryItem: NavItem = { href: '/glossary', label: 'Glossary',  icon: BookMarked }
const profileItem:  NavItem = { href: '/profile',  label: 'Profile',   icon: User       }

const adminItems: NavItem[] = [
  { href: '/admin/users',   label: 'Users',   icon: Users      },
  { href: '/admin/areas',   label: 'Areas',   icon: MapPin     },
  { href: '/admin/teams',   label: 'Teams',   icon: UsersRound },
  { href: '/admin/lookups', label: 'Lookups', icon: Settings   },
]
const superAdminItems: NavItem[] = [
  { href: '/admin/tenants', label: 'Tenants', icon: Building2 },
]

const ROLE_BADGE_VARIANT: Record<string, string> = {
  super_admin: 'bg-purple-600/20 text-purple-700 dark:text-purple-300 border-purple-600/40',
  admin:       'bg-blue-600/20 text-blue-700 dark:text-blue-300 border-blue-600/40',
  manager:     'bg-amber-600/20 text-amber-700 dark:text-amber-300 border-amber-600/40',
  contributor: 'bg-green-600/20 text-green-700 dark:text-green-300 border-green-600/40',
  viewer:      'bg-zinc-600/20 text-foreground border-zinc-600/40',
}

const STORAGE_KEY = 'kaizen-sidebar-collapsed'

// ─── Sidebar ──────────────────────────────────────────────────────────────────

type SidebarProps = {
  collapsed: boolean
  onToggle: () => void
}

export function Sidebar({ collapsed, onToggle }: SidebarProps) {
  const { pathname } = useLocation()
  const auth = useAuth()
  const user = auth.status === 'authenticated' ? auth.user : null
  const { logout } = auth

  const isAdmin      = user ? hasRole(user.roleCode, 'admin') : false
  const isSuperAdmin = user ? hasRole(user.roleCode, 'super_admin') : false

  const adminNavItems = [
    ...adminItems,
    ...(isSuperAdmin ? superAdminItems : []),
  ]

  // Group open/close state — closed by default, remembered per group in
  // localStorage so the sidebar stays the way the user left it.
  const [groupOpen, setGroupOpen] = useState<Record<string, boolean>>(() => readNavGroupState())
  const setGroup = useCallback((id: string, val: boolean) => {
    setGroupOpen(prev => {
      const next = { ...prev, [id]: val }
      writeNavGroupState(next)
      return next
    })
  }, [])
  const collapseAll = useCallback(() => {
    setGroupOpen({})
    writeNavGroupState({})
  }, [])

  return (
    <aside
      className={cn(
        'print:hidden flex flex-col shrink-0 border-r border-border/60 bg-card min-h-screen transition-all duration-200',
        collapsed ? 'w-14' : 'w-56',
      )}
    >
      {/* Brand + toggle */}
      <div className={cn(
        'flex items-center border-b border-border/60 h-14 px-3 gap-2',
        collapsed ? 'justify-center' : 'justify-start',
      )}>
        {!collapsed && (
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xl font-bold text-foreground">改善</span>
            <span className="text-sm font-semibold text-foreground leading-tight truncate">Kaizen</span>
          </div>
        )}
        {collapsed && (
          <span className="text-xl font-bold text-foreground">改</span>
        )}
        {!collapsed && <ThemeToggle className="h-7 w-7 ml-auto shrink-0" />}
        <Button
          variant="ghost"
          size="icon"
          className={cn('h-7 w-7 text-foreground hover:text-foreground shrink-0', collapsed && 'mx-auto')}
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
        {!collapsed && (
          <div className="flex justify-end px-2 pb-1">
            <button
              onClick={collapseAll}
              className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Collapse all groups"
            >
              <ChevronsUp className="h-3 w-3" />
              Collapse all
            </button>
          </div>
        )}
        {groups.map(group => (
          <NavGroup
            key={group.id}
            id={group.id}
            label={group.label}
            icon={group.icon}
            collapsed={collapsed}
            open={groupOpen[group.id] ?? false}
            onOpenChange={(val) => setGroup(group.id, val)}
          >
            {group.items.map(item => (
              <NavLink key={item.href} item={item} pathname={pathname} collapsed={collapsed} indent />
            ))}
          </NavGroup>
        ))}

        <div className="px-1.5 py-2">
          <Separator />
        </div>

        <NavLink item={guideItem} pathname={pathname} collapsed={collapsed} />
        <NavLink item={glossaryItem} pathname={pathname} collapsed={collapsed} />
        <NavLink item={profileItem} pathname={pathname} collapsed={collapsed} />

        {/* Admin section — visible to admin+ */}
        {isAdmin && (
          <>
            <div className="px-1.5 py-2">
              <Separator />
            </div>
            <NavGroup
              id="admin"
              label="Admin"
              icon={Settings}
              collapsed={collapsed}
              open={groupOpen['admin'] ?? false}
              onOpenChange={(val) => setGroup('admin', val)}
            >
              {adminNavItems.map(item => (
                <NavLink key={item.href} item={item} pathname={pathname} collapsed={collapsed} indent />
              ))}
            </NavGroup>
          </>
        )}
      </nav>

      {/* User identity + Sign out */}
      <div className="px-1.5 py-3 border-t border-border/60 space-y-2">
        {/* User identity block — only in expanded mode */}
        {!collapsed && user && (
          <div className="px-2 py-1.5 rounded-md bg-foreground/5 space-y-1">
            <p className="text-xs font-medium text-foreground truncate">
              {user.firstName} {user.lastName}
            </p>
            <span className={cn(
              'inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded border leading-none',
              ROLE_BADGE_VARIANT[user.roleCode] ?? ROLE_BADGE_VARIANT.viewer,
            )}>
              {roleLabel(user.roleCode)}
            </span>
          </div>
        )}

        {collapsed && (
          <div className="flex justify-center">
            <ThemeToggle className="h-9 w-9" />
          </div>
        )}

        {collapsed
          ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="w-full h-9 text-foreground hover:text-foreground"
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
              className="w-full justify-start gap-2 text-foreground hover:text-foreground"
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
  indent = false,
}: {
  item: NavItem
  pathname: string
  collapsed: boolean
  indent?: boolean
}) {
  const active = pathname === item.href || pathname.startsWith(item.href + '/')

  const linkClass = cn(
    'flex items-center gap-2.5 py-2 rounded-md text-sm font-medium transition-colors relative',
    indent ? 'pl-6 pr-2.5' : 'px-2.5',
    active
      ? 'bg-primary/15 text-foreground border-l-2 border-primary'
      : 'text-foreground hover:bg-accent hover:text-foreground border-l-2 border-transparent',
    collapsed && 'justify-center px-0 pl-0',
  )

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Link to={item.href} className={cn(
            'flex items-center justify-center w-9 h-9 mx-auto rounded-md transition-colors',
            active
              ? 'bg-primary/15 text-foreground'
              : 'text-foreground hover:bg-accent hover:text-foreground',
          )}>
            <item.icon className="h-4 w-4 shrink-0" />
          </Link>
        </TooltipTrigger>
        <TooltipContent side="right">{item.label}</TooltipContent>
      </Tooltip>
    )
  }

  return (
    <Link to={item.href} className={linkClass}>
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
