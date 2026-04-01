import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  output: 'standalone',
  experimental: {
    typedRoutes: false,
  },
  env: {
    NEXT_PUBLIC_API_URL:    process.env.NEXT_PUBLIC_API_URL    ?? 'http://localhost:14851',
    NEXT_PUBLIC_APP_VERSION: process.env.GUIDE_VERSION         ?? '1.0.0',
    NEXT_PUBLIC_GUIDE_AUTHOR: process.env.GUIDE_AUTHOR         ?? 'Kaizen Contributors',
  },
}

export default nextConfig
