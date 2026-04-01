import { redirect } from 'next/navigation'

/**
 * Root page — redirects authenticated users to dashboard.
 * The (app)/layout.tsx auth guard will further redirect to /login if
 * the JWT cookie is missing.
 */
export default function RootPage() {
  redirect('/dashboard')
}
