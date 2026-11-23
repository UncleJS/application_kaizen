# Kaizen Web App — UI/UX Reference Summary

[![License: CC BY-SA 4.0](https://img.shields.io/badge/License-CC%20BY--SA%204.0-lightgrey.svg)](../../LICENSE.md) [![Status: Historical](https://img.shields.io/badge/Status-Historical-lightgrey)](../../README.md) [![API: Elysia + Bun](https://img.shields.io/badge/API-Elysia%20%2B%20Bun-f6c90e?logo=bun)](https://elysiajs.com/) [![DB: MariaDB](https://img.shields.io/badge/DB-MariaDB%20%2B%20Drizzle-003545?logo=mariadb)](https://mariadb.org/)

> **Historical document.** This is a planning/reference snapshot and may describe superseded architecture (for example Next.js, or earlier session and auth details). The current system is described in the [README](../../README.md) and the code.


---

## Table of Contents

- [Overall Architecture & Theme](#overall-architecture--theme)
- [Color & Theme System](#color--theme-system)
- [Layout Architecture](#layout-architecture)
  - [Root Layout](#root-layout)
  - [App Layout (Protected Routes)](#app-layout-protected-routes)
- [Navigation & Sidebar](#navigation--sidebar)
  - [Sidebar Features](#sidebar-features)
  - [Active Link Styling](#active-link-styling)
  - [Nav Group Collapsible Behavior](#nav-group-collapsible-behavior)
- [Shared Components & Patterns](#shared-components--patterns)
  - [Page Header](#page-header)
  - [Empty State](#empty-state)
  - [Timestamp Cell](#timestamp-cell)
- [UI Components Library](#ui-components-library)
  - [Button](#button)
  - [Badge](#badge)
  - [Card](#card)
  - [Input](#input)
  - [Textarea](#textarea)
  - [Select](#select)
  - [Table](#table)
  - [Dialog](#dialog)
  - [Dropdown Menu](#dropdown-menu)
  - [Tooltip](#tooltip)
  - [Collapsible](#collapsible)
  - [Popover & Calendar](#popover--calendar)
  - [Tabs](#tabs)
- [Form & CRUD Patterns](#form--crud-patterns)
  - [Create/Edit Form Structure](#createedit-form-structure)
  - [List Page Structure](#list-page-structure)
  - [Detail Page Structure](#detail-page-structure)
- [Charts & Visualizations](#charts--visualizations)
  - [Dashboard Stats](#dashboard-stats)
  - [Chart Colors](#chart-colors)
  - [KPI Timeline](#kpi-timeline)
- [Responsive Behavior](#responsive-behavior)
  - [Breakpoints & Grid Patterns](#breakpoints--grid-patterns)
  - [Sidebar Responsive](#sidebar-responsive)
- [Interaction Patterns](#interaction-patterns)
  - [Loading & Errors](#loading--errors)
  - [Hover Effects](#hover-effects)
  - [Focus & Accessibility](#focus--accessibility)
  - [Search & Filter](#search--filter)
  - [Sorting](#sorting)
  - [Modals & Dialogs](#modals--dialogs)
  - [Toast/Notifications](#toastnotifications)
- [Guide Layout & Educational Content](#guide-layout--educational-content)
  - [Guide Badges](#guide-badges)
  - [Table of Contents](#table-of-contents)
  - [Callout Blocks](#callout-blocks)
  - [Thinking Pattern](#thinking-pattern)
  - [License Footer](#license-footer)
- [Playwright E2E Test Patterns](#playwright-e2e-test-patterns)
  - [Navigation Tests](#navigation-tests)
  - [Form Tests](#form-tests)
  - [Test Coverage Areas](#test-coverage-areas)
- [Key Design Principles to Preserve](#key-design-principles-to-preserve)
- [File Reference Index](#file-reference-index)
  - [Configuration](#configuration)
  - [Layouts](#layouts)
  - [Sidebar & Navigation](#sidebar--navigation)
  - [Pages](#pages)
  - [UI Components](#ui-components)
  - [Shared Components](#shared-components)
  - [Styles](#styles)
  - [Tests](#tests)

---

## Overall Architecture & Theme

**Location**: `/apps/web`  
**Framework**: Vite 6, React 19, React Router 7 (SPA — no server components)  
**Styling**: Tailwind CSS 3.4 + CSS Variables (HSL-based)  
**UI Components**: Radix UI primitives + shadcn/ui patterns  
**Icons**: lucide-react (0.379.0)  
**Charts**: recharts (2.12.7) with dark theme customization  
**Testing**: Playwright E2E (navigation, CRUD flows)

[↑ Back to TOC](#table-of-contents)

---

## Color & Theme System

**Globals**: `/apps/web/src/app/globals.css`  
**Tailwind Config**: `/apps/web/tailwind.config.ts`

- **Dark Mode Only**: `darkMode: 'class'` with `<html class="dark">`
- **Color Palette** (all HSL CSS variables):
  - `--background`: 0 0% 7% (near-black)
  - `--foreground`: 0 0% 98% (near-white)
  - `--card`: 0 0% 11% (slightly lighter than bg)
  - `--primary`: 217 91% 60% (bright cyan/blue)
  - `--destructive`: 0 72% 42% (red)
  - `--accent`: 0 0% 16% (dark gray for hovers)
  - `--muted`: 0 0% 16%
  - `--border`: 0 0% 20%
  - `--ring`: 217 91% 60% (matches primary for focus)

**Custom Badge Variants** (beyond default):
- `success`: `bg-green-600 text-white`
- `warning`: `bg-amber-500 text-black`

**Role-based Badge Colors** (sidebar user info):
- `super_admin`: Purple (600/20 bg, 300 text)
- `admin`: Blue (600/20 bg, 300 text)
- `manager`: Amber (600/20 bg, 300 text)
- `contributor`: Green (600/20 bg, 300 text)
- `viewer`: Zinc (600/20 bg, default text)

[↑ Back to TOC](#table-of-contents)

---

## Layout Architecture

### Root Layout
**File**: `/apps/web/src/app/layout.tsx`
- Uses Inter font (Google Fonts)
- Wraps entire app in `<AuthProvider>` + `<TooltipProvider>`
- HTML forced to `dark` class mode

### App Layout (Protected Routes)
**File**: `/apps/web/src/app/(app)/layout.tsx`
- Protected by auth context — redirects to `/login` if unauthenticated
- **Flex grid**: `<Sidebar /> | <main className="flex-1">`
- Main content: `overflow-y-auto p-6 bg-background`
- Sidebar state persisted via `localStorage` (key: `kaizen-sidebar-collapsed`)

[↑ Back to TOC](#table-of-contents)

---

## Navigation & Sidebar

**Components**: 
- `/apps/web/src/components/layout/sidebar.tsx` (334 lines)
- `/apps/web/src/components/layout/nav-group.tsx` (60 lines)

### Sidebar Features
- **Collapsed Mode**: 56px icon-only (w-14); expanded 224px (w-56)
- **Brand**: Japanese kanji "改" (kai = change) + "Kaizen" text label
- **Toggle Button**: PanelLeftOpen/PanelLeftClose icons, top-right corner
- **Collapsible Nav Groups**: 5 main groups (stored state per group in localStorage)
  - Overview (Dashboard, Stats)
  - Work Items (Items, Actions)
  - Analysis (RCA, Waste, A3 Reports)
  - Events & Audits (Kaizen Events, 5S Audits)
  - Performance (KPIs, Value Stream Maps)
- **Additional Links**: TPS Guide, Glossary, Profile
- **Admin Section**: Users, Areas, Teams (+ Tenants for super_admin)
- **User Info Block** (expanded mode only):
  - First + Last Name
  - Role badge (with variant styling)
- **Sign Out**: Button or icon-only (collapsed), always at footer

### Active Link Styling
- `bg-primary/15 text-white border-l-2 border-primary`
- Inactive: `hover:bg-white/10 border-l-2 border-transparent`
- Collapse mode: centered square buttons with primary/15 background on active

### Nav Group Collapsible Behavior
- **Icons**: Small (h-3.5 w-3.5), white text
- **Labels**: Uppercase, 10px font, tracking-widest
- **Chevron**: Rotates -90° when collapsed
- **Persistence**: `localStorage[kaizen-nav-group-{id}]`

[↑ Back to TOC](#table-of-contents)

---

## Shared Components & Patterns

### Page Header
**File**: `/apps/web/src/components/shared/page-header.tsx`

```tsx
<PageHeader 
  title="Items"
  description="Manage work items"
  breadcrumb={[{label: 'Items', href: '/items'}]}
  action={<Button>+ New Item</Button>}
/>
```
- **Layout**: Flex, space-between, title left / action right
- **Breadcrumb**: Text-xs, "/" separator, hover underline
- **Title**: text-xl font-semibold
- **Description**: text-sm text-foreground (optional)

### Empty State
**File**: `/apps/web/src/components/shared/empty-state.tsx`

```tsx
<EmptyState
  icon={ClipboardList}
  title="No items"
  description="Create your first item"
  action={<Button>+ New</Button>}
/>
```
- **Icon**: muted background (p-4, rounded-full)
- **Centered layout**: py-16, flex items-center justify-center
- **Text**: sm font-medium title, xs description

### Timestamp Cell
**File**: `/apps/web/src/components/shared/timestamp-cell.tsx`
- Formats `fmtDateTime()` and `fmtDate()` utilities
- Used in lists/tables for created/updated timestamps

[↑ Back to TOC](#table-of-contents)

---

## UI Components Library

All extend from Radix UI primitives with Tailwind styling.

### Button
- **Variants**: default, destructive, outline, secondary, ghost, link
- **Sizes**: default (h-9 px-4), sm (h-8 px-3), lg (h-10 px-8), icon (h-9 w-9)
- **Focus**: ring-2 ring-ring
- **Disabled**: opacity-50, pointer-events-none

### Badge
- **Variants**: default (primary), secondary, destructive, outline, success, warning
- **Shape**: rounded-full, px-2.5 py-0.5
- **Size**: text-xs font-semibold

### Card
- **Structure**: Card > CardHeader | CardContent | CardFooter
- **Styling**: rounded-lg, border border-border, bg-card, shadow-sm
- **Header**: flex flex-col space-y-1.5 p-6
- **Content**: p-6 pt-0
- **Title**: text-lg font-semibold
- **Description**: text-sm text-foreground

### Input
- **Base**: h-9 w-full, rounded-md, border border-input
- **Focus**: ring-2 ring-ring
- **Placeholder**: text-foreground
- **File input**: special styling (border-0, transparent bg)

### Textarea
- **Base**: min-h-[80px], border border-input, rounded-md
- **Padding**: px-3 py-2
- **Focus**: ring-2 ring-ring

### Select
- **Trigger**: h-9, rounded-md, border border-input
- **Content**: rounded-md, bg-card, shadow-lg
- **Items**: px-2 py-1.5, cursor-default, hover:bg-accent
- **Icons**: ChevronDown/ChevronUp from lucide

### Table
- **Wrapper**: overflow-auto div
- **Row**: border-b border-border/30, hover:bg-accent/40
- **Header**: h-9, text-xs font-medium, text-foreground
- **Cell**: px-4 py-2.5, text-sm

### Dialog
- **Overlay**: fixed inset-0, bg-black/60, backdrop-blur-sm
- **Content**: max-w-lg, rounded-lg, border border-border, bg-card, p-6, shadow-xl
- **Close**: absolute right-4 top-4, X icon
- **Animations**: fade-in/out, zoom-in/out-95

### Dropdown Menu
- **Content**: min-w-[8rem], rounded-md, bg-popover, border, shadow-lg
- **Item**: px-2 py-1.5, text-sm, cursor-default, hover:bg-accent
- **Separator**: h-px bg-border
- **Sub menus**: ChevronRight icon

### Tooltip
- **Content**: rounded-md, bg-popover, text-popover-foreground
- **Delay**: 300ms (configurable in TooltipProvider)
- **Side alignment**: auto-adjusts (right, top, bottom, left)

### Collapsible
- **Trigger**: clickable, rotates chevron on state change
- **Content**: smooth height transition

### Popover & Calendar
- **Date picker**: react-day-picker (9.14.0)
- **Popover**: Radix UI with positioned calendar widget
- **Date-only input**: Custom component for YYYY-MM-DD format

### Tabs
- **Trigger**: flex items-center, border-b border-transparent, hover:border-border
- **Active**: border-primary, text-foreground
- **Content**: pt-2

[↑ Back to TOC](#table-of-contents)

---

## Form & CRUD Patterns

### Create/Edit Form Structure
**Example**: `/apps/web/src/app/(app)/items/new/page.tsx`

```tsx
<div className="max-w-xl space-y-4">
  <h1 className="text-xl font-semibold">New Item</h1>
  <Card>
    <CardHeader><CardTitle className="text-sm">Item details</CardTitle></CardHeader>
    <CardContent>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Title *">
          <Input required onChange={...} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Type *">
            <Select onValueChange={...}>
              <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
              <SelectContent>
                {items.map(t => <SelectItem key={t.id} value={String(t.id)}>{t.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <Button type="submit" disabled={pending}>Create</Button>
      </form>
    </CardContent>
  </Card>
</div>
```

**Key Patterns**:
- Form wrapped in Card
- `max-w-xl` constraint for readability
- `space-y-4` between fields
- 2-column grid for related fields
- Required fields marked with `*`
- Select dropdowns use Radix UI primitive
- Async submit via `useMutation` hook with `pending` state
- Redirects on success

### List Page Structure
**Example**: `/apps/web/src/app/(app)/items/page.tsx`

```tsx
<div className="space-y-6">
  <PageHeader 
    title="Items" 
    action={<Link href="/items/new"><Button>+ New Item</Button></Link>}
  />
  
  <div className="flex gap-4">
    <Input placeholder="Search items…" onChange={...} />
    <Button variant="outline">Filter</Button>
  </div>
  
  {rows.length === 0 && <EmptyState icon={ClipboardList} title="No items" />}
  
  <Table>
    <TableHeader>
      <TableRow>
        <TableHead>Title</TableHead>
        <TableHead onClick={() => handleSort('status')}>
          Status <SortIcon />
        </TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {sorted.map(row => (
        <TableRow key={row.id}>
          <TableCell>
            <Link href={`/items/${row.id}`} className="hover:text-primary">
              {row.title}
            </Link>
          </TableCell>
          <TableCell><Badge>{statusMap[row.statusId]}</Badge></TableCell>
          <TableCell>
            <DropdownMenu>
              <DropdownMenuTrigger><MoreHorizontal className="h-4 w-4" /></DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem asChild>
                  <Link href={`/items/${row.id}/edit`}>Edit</Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </TableCell>
        </TableRow>
      ))}
    </TableBody>
  </Table>
</div>
```

**Key Patterns**:
- PageHeader with action button
- Search input + optional filters
- EmptyState when no data
- Sortable table columns
- Status displayed as Badge
- Row actions via DropdownMenu (MoreHorizontal icon)
- Responsive: grid-cols-2 on mobile, grid-cols-[...] on desktop

### Detail Page Structure
**Example**: `/apps/web/src/app/(app)/items/[id]/page.tsx`

```tsx
<div className="space-y-5 max-w-3xl">
  <div className="flex items-center gap-3">
    <Button variant="ghost" size="sm" onClick={() => router.back()}>
      <ArrowLeft className="h-4 w-4 mr-1" /> Back
    </Button>
    <h1 className="text-xl font-semibold flex-1 truncate">{item.title}</h1>
    <Badge variant="outline">{statusMap[item.statusId]}</Badge>
  </div>
  
  <Card>
    <CardContent className="pt-5 grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
      <Row label="Type" value={typeMap[item.itemTypeId]} />
      <Row label="Status" value={statusMap[item.statusId]} />
      {/* ... more rows ... */}
    </CardContent>
  </Card>
  
  {item.description && (
    <Card>
      <CardHeader><CardTitle className="text-sm">Description</CardTitle></CardHeader>
      <CardContent>
        <p className="text-sm text-foreground whitespace-pre-wrap">{item.description}</p>
      </CardContent>
    </Card>
  )}
  
  <Card>
    <CardHeader><CardTitle className="text-sm">History</CardTitle></CardHeader>
    <CardContent>
      {history.map(h => (
        <div key={h.id} className="border-b last:border-0 py-2 text-xs">
          <span className="text-foreground/70">{fmtDateTime(h.changedAt)}</span> — 
          <span className="text-primary">{h.action}</span>
          <span className="text-foreground ml-2">{userMap[h.changedBy]}</span>
        </div>
      ))}
    </CardContent>
  </Card>
</div>
```

**Key Patterns**:
- Back button (uses router.back())
- Title with status badge
- 2-column layout for metadata
- Text-sm, gap-x-8 for spacing
- History/audit trail at bottom
- `whitespace-pre-wrap` for descriptions

[↑ Back to TOC](#table-of-contents)

---

## Charts & Visualizations

**Library**: recharts (2.12.7)

### Dashboard Stats
**File**: `/apps/web/src/app/(app)/stats/page.tsx`

```tsx
// StatCard component
<Card>
  <CardContent className="pt-5 pb-4 flex items-start gap-4">
    <div className={`p-2 rounded-md ${highlight ? 'bg-destructive/15' : 'bg-primary/10'}`}>
      <Icon className={`h-5 w-5 ${highlight ? 'text-destructive' : 'text-primary'}`} />
    </div>
    <div>
      <p className="text-2xl font-bold leading-none">{value}</p>
      <p className="text-sm text-foreground mt-1">{title}</p>
      {sub && <p className="text-xs text-foreground mt-0.5">{sub}</p>}
    </div>
  </CardContent>
</Card>

// Chart rendering
<Section title="Item Pipeline (opened vs closed)">
  <ResponsiveContainer width="100%" height={220}>
    <LineChart data={pipeline}>
      <CartesianGrid strokeDasharray="3 3" stroke="#333" />
      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
      <YAxis tick={{ fontSize: 11 }} />
      <Tooltip contentStyle={{ background: '#1a1a1a', border: '1px solid #333' }} />
      <Legend />
      <Line type="monotone" dataKey="opened" stroke="#60a5fa" dot={false} />
      <Line type="monotone" dataKey="closed" stroke="#4ade80" dot={false} />
    </LineChart>
  </ResponsiveContainer>
</Section>
```

### Chart Colors
```tsx
const COLORS = [
  '#4ade80',  // green-400
  '#60a5fa',  // blue-400
  '#f59e0b',  // amber-400
  '#f87171',  // red-400
  '#a78bfa',  // purple-400
  '#34d399',  // emerald-400
  '#fb923c',  // orange-400
  '#818cf8',  // indigo-400
]
```

### KPI Timeline
**File**: `/apps/web/src/app/(app)/kpis/page.tsx`
- Uses LineChart with ReferenceLine for baseline/target
- X-axis: date strings, Y-axis: numeric values
- Tooltip customization for dark theme

[↑ Back to TOC](#table-of-contents)

---

## Responsive Behavior

### Breakpoints & Grid Patterns

**Dashboard (stats row)**:
```tsx
<div className="grid grid-cols-2 md:grid-cols-4 gap-4">
```
- Mobile: 2 columns
- Tablet+: 4 columns

**Dashboard (content grid)**:
```tsx
<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
<div className="grid grid-cols-1 md:grid-cols-3 gap-4">
```
- Mobile: 1 column (stacked)
- Tablet+: 2–3 columns

**Tables**:
- Wrapped in `overflow-auto` for horizontal scroll on mobile
- Column widths: fixed px-4 padding, text-sm size

**Forms**:
```tsx
<div className="grid grid-cols-2 gap-4">
  <Field>...</Field>
  <Field>...</Field>
</div>
```
- Mobile: likely 1 column (if no mobile-specific override)
- Desktop: 2 columns

### Sidebar Responsive
- Sidebar is **always present** on left (not hidden on mobile)
- Collapse toggle available at all sizes
- In collapsed mode: w-14 (icon-only)
- On small screens: visually narrower but still present

[↑ Back to TOC](#table-of-contents)

---

## Interaction Patterns

### Loading & Errors
```tsx
if (status === 'loading' || status === 'idle') {
  return <div className="text-sm text-foreground">Loading…</div>
}
if (status === 'error') {
  return <div className="text-sm text-destructive">Error: {error}</div>
}
```

### Hover Effects
- Table rows: `hover:bg-accent/40`
- Links: `hover:text-primary` or `hover:underline`
- Buttons: Variant-specific (default: `hover:bg-primary/90`, ghost: `hover:bg-accent`, etc.)
- Nav links: `hover:bg-white/10`

### Focus & Accessibility
- All interactive elements: `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`
- Ring color matches primary for consistency
- Tooltips: 300ms delay before showing

### Search & Filter
```tsx
<Input 
  placeholder="Search items…" 
  value={search} 
  onChange={e => setSearch(e.target.value)}
/>
```
- Real-time filtering (no separate search button)
- Placeholder text in foreground color

### Sorting
```tsx
<TableHead onClick={() => handleSort('title')}>
  Title {sortKey === 'title' && (sortDir === 'asc' ? <ArrowUp /> : <ArrowDown />)}
</TableHead>
```
- Click header to toggle sort
- Arrow icons indicate sort direction (asc: up, desc: down)
- Inactive columns show `ArrowUpDown` with opacity-40

### Modals & Dialogs
- **Overlay**: dark with blur effect
- **Content**: max-w-lg, centered, shadow-xl
- **Close**: X button top-right
- **Animation**: smooth zoom + fade

### Toast/Notifications
- No explicit toast library shown; likely API success/error states
- Errors display as red text: `text-destructive`
- Pending states use loading text

[↑ Back to TOC](#table-of-contents)

---

## Guide Layout & Educational Content

**File**: `/apps/web/src/components/guide/guide-layout.tsx`

### Guide Badges
- Shields.io badge images (License CC BY-SA, Version, Built with, Status)
- Row at top of guide pages

### Table of Contents
```tsx
<GuideToc items={[
  { id: 'intro', label: 'Introduction', level: 1 },
  { id: 'principles', label: 'Key Principles', level: 2 },
]} />
```
- Bordered card with nav links
- Indented level-2 items

### Callout Blocks
```tsx
<Callout variant="principles">
  Key principles about Kaizen...
</Callout>
<Callout variant="mistakes">
  Common mistakes to avoid...
</Callout>
<Callout variant="app">
  How this works in the application...
</Callout>
<Callout variant="reading">
  Further reading...
</Callout>
```
- Left border (4px) with color per variant
- Uppercase label + colored text
- Blue, Amber, Green, Purple borders respectively

### Thinking Pattern
```tsx
<ThinkingPattern>
  A blockquote explaining the reasoning...
</ThinkingPattern>
```
- Italic, left-border (4px primary color)
- Uppercase "Thinking Pattern" label

### License Footer
- CC BY-SA 4.0 badge + legal text
- Links to Creative Commons

[↑ Back to TOC](#table-of-contents)

---

## Playwright E2E Test Patterns

**Files**: `/apps/web/e2e/*.spec.ts`

### Navigation Tests
**File**: `navigation.spec.ts`
```ts
test(`navigates to ${item.label} page`, async ({ page }) => {
  const groupTrigger = page.getByText(item.group, { exact: false }).first()
  if (await groupTrigger.isVisible()) await groupTrigger.click()
  
  await page.locator(`a[href="${item.href}"]`).first().click()
  await page.waitForURL(new RegExp(item.href), { timeout: 10_000 })
  await expect(page.locator('h1').first()).toBeVisible()
})
```

### Form Tests
**File**: `items.spec.ts`
```ts
test('creates a new item via the form', async ({ page }) => {
  await page.getByRole('link', { name: /new item/i }).first().click()
  
  // Fill required field
  await page.locator('label').filter({ hasText: /^title \*$/i })
    .locator('xpath=..').locator('input').fill(UNIQUE)
  
  // Select dropdown
  await page.locator('label').filter({ hasText: /^type \*$/i })
    .locator('xpath=..').locator('[role="combobox"]').click()
  await page.locator('[role="option"]').first().click()
  
  // Submit
  await page.getByRole('button', { name: /create item|save|submit/i }).click()
  await page.waitForURL(url => !url.pathname.endsWith('/new'), { timeout: 10_000 })
})
```

### Test Coverage Areas
1. **Navigation**: All sidebar links navigate correctly
2. **List Pages**: Headings, buttons, search filters
3. **Create Forms**: Field filling, dropdown selection, submission
4. **Edit Pages**: Load item data, modify fields, persist changes
5. **Sort & Filter**: Column sorting, search input
6. **Row Actions**: Dropdown menus with View/Edit options
7. **Sidebar Collapse/Expand**: Toggle state and navigation still works
8. **Auth**: Login page, redirect to login when unauthenticated

[↑ Back to TOC](#table-of-contents)

---

## Key Design Principles to Preserve

1. **High-Contrast Dark Theme**: Always dark bg/light text; no light mode toggle
2. **Consistent Spacing**: `space-y-4`, `gap-4`, `p-6` throughout
3. **Card-Based Layout**: All content wrapped in Card components
4. **Sidebar Navigation**: Collapsible, persistent sidebar with role-based visibility
5. **Table-Driven Lists**: Tables with badges, dropdowns, sortable columns
6. **Form Structure**: Max-width containers, grid layouts, required field indicators
7. **Icon Usage**: lucide-react for all glyphs (nav, actions, badges)
8. **Semantic Colors**: Primary (cyan), Destructive (red), Success (green), Warning (amber)
9. **Accessibility**: Ring-based focus, ARIA labels, keyboard navigation
10. **Responsive Grids**: `grid-cols-1 md:grid-cols-N` pattern for mobile/desktop
11. **Recharts Integration**: Dark-themed line/bar/pie charts with consistent color palette
12. **TPS/Kaizen Branding**: Japanese characters, Toyota Production System language, guide content

[↑ Back to TOC](#table-of-contents)

---

## File Reference Index

### Configuration
- `tailwind.config.ts` — Theme colors, dark mode
- `postcss.config.cjs` — Tailwind + autoprefixer
- `next.config.ts` — Next.js settings
- `playwright.config.ts` — E2E test config

### Layouts
- `src/app/layout.tsx` — Root layout
- `src/app/(app)/layout.tsx` — Protected app layout with sidebar
- `src/app/(app)/admin/layout.tsx` — Admin sub-layout

### Sidebar & Navigation
- `src/components/layout/sidebar.tsx` — Main sidebar component
- `src/components/layout/nav-group.tsx` — Collapsible nav groups

### Pages
- `src/app/(app)/dashboard/page.tsx` — Overview dashboard with stat cards
- `src/app/(app)/items/page.tsx` — Items list with table
- `src/app/(app)/items/new/page.tsx` — Create item form
- `src/app/(app)/items/[id]/page.tsx` — Item detail view
- `src/app/(app)/items/[id]/edit/page.tsx` — Edit item form
- `src/app/(app)/stats/page.tsx` — Stats dashboard with recharts
- `src/app/(app)/kpis/page.tsx` — KPI management with table + timeline
- `src/app/(app)/actions/page.tsx` — Actions list
- `src/app/(app)/rca/page.tsx` — Root cause analysis
- `src/app/(app)/waste/page.tsx` — Waste identification
- `src/app/(app)/a3/page.tsx` — A3 reports
- `src/app/(app)/kaizen/page.tsx` — Kaizen events
- `src/app/(app)/audit/page.tsx` — 5S audits
- `src/app/(app)/vsm/page.tsx` — Value stream maps
- `src/app/guide/page.tsx` — TPS guide index
- `src/app/guide/[id]/page.tsx` — Guide detail pages

### UI Components
- `src/components/ui/button.tsx` — Button variants
- `src/components/ui/badge.tsx` — Badge variants
- `src/components/ui/card.tsx` — Card structure
- `src/components/ui/input.tsx` — Text input
- `src/components/ui/textarea.tsx` — Multi-line input
- `src/components/ui/select.tsx` — Select dropdown (Radix UI)
- `src/components/ui/table.tsx` — Table structure
- `src/components/ui/dialog.tsx` — Modal dialogs
- `src/components/ui/dropdown-menu.tsx` — Dropdown menus
- `src/components/ui/tooltip.tsx` — Tooltips
- `src/components/ui/tabs.tsx` — Tab groups
- `src/components/ui/label.tsx` — Form labels
- `src/components/ui/popover.tsx` — Popovers
- `src/components/ui/calendar.tsx` — Date picker calendar
- `src/components/ui/date-only-input.tsx` — Date-only input wrapper
- `src/components/ui/collapsible.tsx` — Collapsible sections
- `src/components/ui/separator.tsx` — Divider lines

### Shared Components
- `src/components/shared/page-header.tsx` — Page title + action header
- `src/components/shared/empty-state.tsx` — Empty state placeholder
- `src/components/shared/timestamp-cell.tsx` — Date/time formatting
- `src/components/guide/guide-layout.tsx` — Guide page components

### Styles
- `src/app/globals.css` — Base styles, CSS variables

### Tests
- `e2e/navigation.spec.ts` — Sidebar navigation tests
- `e2e/items.spec.ts` — Items CRUD tests
- `e2e/kaizen.spec.ts` — Kaizen events tests
- `e2e/auth.spec.ts` — Authentication tests
- `e2e/kpis.spec.ts` — KPI page tests
- `e2e/vsm.spec.ts` — VSM page tests
- `e2e/audit.spec.ts` — 5S audit tests
- `e2e/guide.spec.ts` — TPS guide tests
- `e2e/domain-modules.spec.ts` — Feature module tests

[↑ Back to TOC](#table-of-contents)

---

© 2026 UncleJS — Licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
