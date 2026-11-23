import { cn } from '@/lib/utils'

export const LICENSE_URL = 'https://creativecommons.org/licenses/by-sa/4.0/'
export const COPYRIGHT_YEARS = '2026'

/** Licence footer shared by the app shell and the public guide pages. */
export function SiteFooter({ className }: { className?: string }) {
  return (
    <footer
      className={cn('border-t border-border/60 px-6 py-3 text-center text-xs text-muted-foreground', className)}
      data-testid="site-footer"
    >
      © {COPYRIGHT_YEARS} UncleJS — Licensed under{' '}
      <a href={LICENSE_URL} target="_blank" rel="noopener noreferrer license" className="underline hover:text-foreground">
        CC BY-SA 4.0
      </a>
    </footer>
  )
}
