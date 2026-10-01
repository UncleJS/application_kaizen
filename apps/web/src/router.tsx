// ─── Layouts ──────────────────────────────────────────────────────────────────
import AppLayout   from '@/app/(app)/layout'
import AdminLayout from '@/app/(app)/admin/layout'

// ─── Public ───────────────────────────────────────────────────────────────────
import LoginPage    from '@/app/login/page'
import GuidePage    from '@/app/guide/page'
import GuideIdPage  from '@/app/guide/[id]/page'
import GlossaryPage from '@/app/glossary/page'

// ─── App ──────────────────────────────────────────────────────────────────────
import DashboardPage  from '@/app/(app)/dashboard/page'
import StatsPage      from '@/app/(app)/stats/page'
import ProfilePage    from '@/app/(app)/profile/page'

// Items
import ItemsPage      from '@/app/(app)/items/page'
import ItemNewPage    from '@/app/(app)/items/new/page'
import ItemIdPage     from '@/app/(app)/items/[id]/page'
import ItemEditPage   from '@/app/(app)/items/[id]/edit/page'

// Benefits
import BenefitsPage     from '@/app/(app)/benefits/page'
import BenefitNewPage   from '@/app/(app)/benefits/new/page'
import BenefitIdPage    from '@/app/(app)/benefits/[id]/page'
import BenefitEditPage  from '@/app/(app)/benefits/[id]/edit/page'

// Actions
import ActionsPage    from '@/app/(app)/actions/page'
import ActionNewPage  from '@/app/(app)/actions/new/page'
import ActionIdPage   from '@/app/(app)/actions/[id]/page'
import ActionEditPage from '@/app/(app)/actions/[id]/edit/page'

// RCA
import RcaPage     from '@/app/(app)/rca/page'
import RcaNewPage  from '@/app/(app)/rca/new/page'
import RcaIdPage   from '@/app/(app)/rca/[id]/page'
import RcaEditPage from '@/app/(app)/rca/[id]/edit/page'

// Waste
import WastePage     from '@/app/(app)/waste/page'
import WasteNewPage  from '@/app/(app)/waste/new/page'
import WasteIdPage   from '@/app/(app)/waste/[id]/page'
import WasteEditPage from '@/app/(app)/waste/[id]/edit/page'

// Kaizen events
import KaizenPage     from '@/app/(app)/kaizen/page'
import KaizenNewPage  from '@/app/(app)/kaizen/new/page'
import KaizenIdPage   from '@/app/(app)/kaizen/[id]/page'
import KaizenEditPage from '@/app/(app)/kaizen/[id]/edit/page'

// A3
import A3Page     from '@/app/(app)/a3/page'
import A3NewPage  from '@/app/(app)/a3/new/page'
import A3IdPage   from '@/app/(app)/a3/[id]/page'
import A3EditPage from '@/app/(app)/a3/[id]/edit/page'

// KPIs
import KpisPage      from '@/app/(app)/kpis/page'
import KpiNewPage    from '@/app/(app)/kpis/new/page'
import KpiEditPage   from '@/app/(app)/kpis/[id]/edit/page'
import KpiEntryPage  from '@/app/(app)/kpis/[id]/entry/page'

// Audit
import AuditPage            from '@/app/(app)/audit/page'
import AuditTemplateNewPage from '@/app/(app)/audit/templates/new/page'
import AuditTemplateIdPage  from '@/app/(app)/audit/templates/[id]/page'
import AuditTemplateEditPage from '@/app/(app)/audit/templates/[id]/edit/page'
import AuditRunNewPage      from '@/app/(app)/audit/runs/new/page'
import AuditRunIdPage       from '@/app/(app)/audit/runs/[id]/page'
import AuditRunEditPage     from '@/app/(app)/audit/runs/[id]/edit/page'
import AuditRunScorePage    from '@/app/(app)/audit/runs/[id]/score/page'

// VSM
import VsmPage     from '@/app/(app)/vsm/page'
import VsmNewPage  from '@/app/(app)/vsm/new/page'
import VsmEditPage from '@/app/(app)/vsm/[id]/edit/page'

// Admin
import AdminUsersPage      from '@/app/(app)/admin/users/page'
import AdminUserNewPage    from '@/app/(app)/admin/users/new/page'
import AdminUserEditPage   from '@/app/(app)/admin/users/[id]/edit/page'
import AdminTenantsPage    from '@/app/(app)/admin/tenants/page'
import AdminTenantNewPage  from '@/app/(app)/admin/tenants/new/page'
import AdminTenantEditPage from '@/app/(app)/admin/tenants/[id]/edit/page'
import AdminAreasPage      from '@/app/(app)/admin/areas/page'
import AdminAreaNewPage    from '@/app/(app)/admin/areas/new/page'
import AdminAreaEditPage   from '@/app/(app)/admin/areas/[id]/edit/page'
import AdminTeamsPage      from '@/app/(app)/admin/teams/page'
import AdminTeamNewPage    from '@/app/(app)/admin/teams/new/page'
import AdminTeamEditPage   from '@/app/(app)/admin/teams/[id]/edit/page'
import AdminLookupsPage    from '@/app/(app)/admin/lookups/page'
import { Navigate, createBrowserRouter } from 'react-router-dom'

export const router = createBrowserRouter([
  // ─── Public routes ────────────────────────────────────────────────────────
  { path: '/login',        element: <LoginPage /> },
  { path: '/guide',        element: <GuidePage /> },
  { path: '/guide/:id',    element: <GuideIdPage /> },
  { path: '/glossary',     element: <GlossaryPage /> },

  // ─── Authenticated app routes ─────────────────────────────────────────────
  {
    element: <AppLayout />,
    children: [
      { index: true,           element: <Navigate to="/dashboard" replace /> },
      { path: '/dashboard',    element: <DashboardPage /> },
      { path: '/stats',        element: <StatsPage /> },
      { path: '/profile',      element: <ProfilePage /> },

      // Items
      { path: '/items',              element: <ItemsPage /> },
      { path: '/items/new',          element: <ItemNewPage /> },
      { path: '/items/:id',          element: <ItemIdPage /> },
      { path: '/items/:id/edit',     element: <ItemEditPage /> },

      // Benefits
      { path: '/benefits',           element: <BenefitsPage /> },
      { path: '/benefits/new',       element: <BenefitNewPage /> },
      { path: '/benefits/:id',       element: <BenefitIdPage /> },
      { path: '/benefits/:id/edit',  element: <BenefitEditPage /> },

      // Actions
      { path: '/actions',            element: <ActionsPage /> },
      { path: '/actions/new',        element: <ActionNewPage /> },
      { path: '/actions/:id',        element: <ActionIdPage /> },
      { path: '/actions/:id/edit',   element: <ActionEditPage /> },

      // RCA
      { path: '/rca',                element: <RcaPage /> },
      { path: '/rca/new',            element: <RcaNewPage /> },
      { path: '/rca/:id',            element: <RcaIdPage /> },
      { path: '/rca/:id/edit',       element: <RcaEditPage /> },

      // Waste
      { path: '/waste',              element: <WastePage /> },
      { path: '/waste/new',          element: <WasteNewPage /> },
      { path: '/waste/:id',          element: <WasteIdPage /> },
      { path: '/waste/:id/edit',     element: <WasteEditPage /> },

      // Kaizen events
      { path: '/kaizen',             element: <KaizenPage /> },
      { path: '/kaizen/new',         element: <KaizenNewPage /> },
      { path: '/kaizen/:id',         element: <KaizenIdPage /> },
      { path: '/kaizen/:id/edit',    element: <KaizenEditPage /> },

      // A3
      { path: '/a3',                 element: <A3Page /> },
      { path: '/a3/new',             element: <A3NewPage /> },
      { path: '/a3/:id',             element: <A3IdPage /> },
      { path: '/a3/:id/edit',        element: <A3EditPage /> },

      // KPIs
      { path: '/kpis',               element: <KpisPage /> },
      { path: '/kpis/new',           element: <KpiNewPage /> },
      { path: '/kpis/:id/edit',      element: <KpiEditPage /> },
      { path: '/kpis/:id/entry',     element: <KpiEntryPage /> },

      // Audit
      { path: '/audit',                         element: <AuditPage /> },
      { path: '/audit/templates/new',           element: <AuditTemplateNewPage /> },
      { path: '/audit/templates/:id',           element: <AuditTemplateIdPage /> },
      { path: '/audit/templates/:id/edit',      element: <AuditTemplateEditPage /> },
      { path: '/audit/runs/new',                element: <AuditRunNewPage /> },
      { path: '/audit/runs/:id',                element: <AuditRunIdPage /> },
      { path: '/audit/runs/:id/edit',           element: <AuditRunEditPage /> },
      { path: '/audit/runs/:id/score',          element: <AuditRunScorePage /> },

      // VSM
      { path: '/vsm',                element: <VsmPage /> },
      { path: '/vsm/new',            element: <VsmNewPage /> },
      { path: '/vsm/:id/edit',       element: <VsmEditPage /> },

      // Admin routes (nested under AdminLayout)
      {
        element: <AdminLayout />,
        children: [
          { path: '/admin/users',              element: <AdminUsersPage /> },
          { path: '/admin/users/new',          element: <AdminUserNewPage /> },
          { path: '/admin/users/:id/edit',     element: <AdminUserEditPage /> },
          { path: '/admin/tenants',            element: <AdminTenantsPage /> },
          { path: '/admin/tenants/new',        element: <AdminTenantNewPage /> },
          { path: '/admin/tenants/:id/edit',   element: <AdminTenantEditPage /> },
          { path: '/admin/areas',              element: <AdminAreasPage /> },
          { path: '/admin/areas/new',          element: <AdminAreaNewPage /> },
          { path: '/admin/areas/:id/edit',     element: <AdminAreaEditPage /> },
          { path: '/admin/teams',              element: <AdminTeamsPage /> },
          { path: '/admin/teams/new',          element: <AdminTeamNewPage /> },
          { path: '/admin/teams/:id/edit',     element: <AdminTeamEditPage /> },
          { path: '/admin/lookups',            element: <AdminLookupsPage /> },
        ],
      },
    ],
  },

  // ─── Catch-all ────────────────────────────────────────────────────────────
  { path: '*', element: <Navigate to="/dashboard" replace /> },
])
