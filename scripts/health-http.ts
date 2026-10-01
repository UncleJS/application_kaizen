/**
 * Quadlet health check. No shell quoting: pass the URL as argv.
 *   bun scripts/health-http.ts http://127.0.0.1:14854/health/live
 */
const url = process.argv[2]
if (!url) process.exit(1)
const response = await fetch(url)
if (!response.ok) process.exit(1)
