import React from 'react'
import ReactDOM from 'react-dom/client'
import { AuthProvider } from '@/lib/auth-context'
import { TooltipProvider } from '@/components/ui/tooltip'
import { router } from '@/router'
import '@/app/globals.css'
import { RouterProvider } from 'react-router-dom'

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { error: null }
  }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 24, fontFamily: 'monospace', color: 'hsl(var(--destructive))', background: 'hsl(var(--background))', minHeight: '100vh' }}>
          <h2>Runtime Error (ErrorBoundary)</h2>
          <pre>{this.state.error.message}</pre>
          {import.meta.env.DEV && <pre>{this.state.error.stack}</pre>}
        </div>
      )
    }
    return this.props.children
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <TooltipProvider delayDuration={300}>
          <RouterProvider router={router} />
        </TooltipProvider>
      </AuthProvider>
    </ErrorBoundary>
  </React.StrictMode>,
)
