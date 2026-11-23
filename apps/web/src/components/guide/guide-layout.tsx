// Guide page layout: badges, TOC, back-to-top links, CC BY-SA footer
// Used on every guide page (embedded app + MDX exports share the same structure)

import { Clock } from 'lucide-react'
import { ThemeToggle } from '@/components/layout/theme-toggle'
import { COPYRIGHT_YEARS, LICENSE_URL } from '@/components/layout/site-footer'

const APP_VERSION    = import.meta.env.VITE_APP_VERSION    ?? '1.0.0'

// ─── Header row: breadcrumb links + theme toggle ─────────────────────────────
export function GuideHeader({ children }: { children: React.ReactNode }) {
  return (
    <header className="mb-2 flex items-center justify-between gap-3">
      <nav aria-label="Breadcrumb" className="flex items-center gap-3">{children}</nav>
      <ThemeToggle />
    </header>
  )
}

// ─── Shields.io badge row ────────────────────────────────────────────────────
export function GuideBadges({}: { _section: string }) {
  return (
    <div className="flex flex-wrap gap-2 mb-6" aria-label="Page badges">
      <img src="https://img.shields.io/badge/License-CC%20BY--SA%204.0-lightgrey.svg" alt="CC BY-SA 4.0" />
      <img src={`https://img.shields.io/badge/Guide-v${APP_VERSION}-blue`} alt={`Guide version ${APP_VERSION}`} />
      <img src="https://img.shields.io/badge/Built%20with-React%20%2B%20Vite-61dafb?logo=react" alt="Built with React and Vite" />
      <img src="https://img.shields.io/badge/API-Elysia%20%2B%20Bun-f6c90e?logo=bun" alt="Elysia + Bun API" />
      <img src="https://img.shields.io/badge/Status-Active-brightgreen" alt="Status: Active" />
    </div>
  )
}

// ─── Table of contents ───────────────────────────────────────────────────────
export type TocItem = { id: string; label: string; level?: 1 | 2 }

export function GuideToc({ items, basePath }: { items: TocItem[]; basePath?: string }) {
  return (
    <nav aria-label="Table of contents" className="mb-8 p-4 rounded-lg border border-border bg-card">
      <h2 id="table-of-contents" className="text-sm font-semibold uppercase tracking-wider text-foreground mb-3">
        Table of Contents
      </h2>
      <ol className="space-y-1">
        {items.map((item) => (
          <li key={item.id} className={item.level === 2 ? 'ml-4' : ''}>
            <a
              href={basePath ? `${basePath}/${item.id}` : `#${item.id}`}
              className="text-sm text-primary hover:underline"
            >
              {item.label}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  )
}

// ─── Back to top link ────────────────────────────────────────────────────────
export function BackToTop() {
  return (
    <div className="mt-8 mb-4 text-right">
      <a href="#table-of-contents" className="text-xs text-foreground hover:text-primary">
        ↑ Back to top
      </a>
    </div>
  )
}

// ─── Common callout blocks ───────────────────────────────────────────────────
type CalloutVariant = 'principles' | 'mistakes' | 'app' | 'reading'

const CALLOUT_STYLES: Record<CalloutVariant, { border: string; text: string; label: string }> = {
  principles: { border: 'border-blue-500',   text: 'text-blue-500',   label: 'Key Principles' },
  mistakes:   { border: 'border-amber-500',  text: 'text-amber-500',  label: 'Common Mistakes' },
  app:        { border: 'border-green-500',  text: 'text-green-500',  label: 'In the Application' },
  reading:    { border: 'border-purple-500', text: 'text-purple-500', label: 'Further Reading' },
}

export function Callout({ variant, children }: { variant: CalloutVariant; children: React.ReactNode }) {
  const style = CALLOUT_STYLES[variant]
  return (
    <div className={`my-6 pl-4 border-l-4 ${style.border} bg-card rounded-r-lg p-4`}>
      <p className={`text-xs font-semibold uppercase tracking-wider ${style.text} mb-2`}>
        {style.label}
      </p>
      <div className="text-sm space-y-1">{children}</div>
    </div>
  )
}

// ─── Thinking pattern highlight ───────────────────────────────────────────────
export function ThinkingPattern({ children }: { children: React.ReactNode }) {
  return (
    <blockquote className="my-6 border-l-4 border-primary pl-4 italic text-foreground">
      <span className="text-xs font-semibold uppercase tracking-wider text-primary block mb-1">
        Thinking Pattern
      </span>
      {children}
    </blockquote>
  )
}

// ─── Reading time ─────────────────────────────────────────────────────────────
export function ReadingTime({ minutes }: { minutes: number }) {
  return (
    <p className="flex items-center gap-1 text-xs text-foreground mb-4">
      <Clock className="h-3 w-3 text-amber-500" />
      Estimated reading time: {minutes} min
    </p>
  )
}

// ─── CC BY-SA Footer ─────────────────────────────────────────────────────────
export function GuideLicenseFooter() {
  return (
    <footer className="mt-16 pt-8 border-t border-border text-xs text-foreground space-y-1">
      <p data-testid="site-footer">
        © {COPYRIGHT_YEARS} UncleJS — Licensed under{' '}
        <a href={LICENSE_URL} className="text-primary hover:underline" target="_blank" rel="noopener noreferrer license">
          CC BY-SA 4.0
        </a>
      </p>
      <p>
        You are free to share and adapt this material for any purpose, including commercially,
        provided you give appropriate credit and distribute under the same license.
      </p>
    </footer>
  )
}
