import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
      <div className="text-center space-y-4">
        <h1 className="text-6xl font-bold text-muted-foreground">404</h1>
        <p className="text-xl">Page not found</p>
        <Link href="/dashboard" className="text-primary hover:underline">
          ← Back to Dashboard
        </Link>
      </div>
    </div>
  )
}
