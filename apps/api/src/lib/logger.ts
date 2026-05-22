/**
 * apps/api/src/lib/logger.ts
 *
 * Minimal structured logger — no external dependency. Emits one JSON line per
 * call to stdout (info/debug) or stderr (warn/error), so the host's journald
 * or any log shipper can parse the stream without further configuration.
 *
 * Why not pino? Pino is ~50KB of dependency and a transport story we don't
 * need yet. This 30-line wrapper covers the immediate use cases (boot banner,
 * route error handler, the one auth-service warn). Swap to pino later if the
 * volume or sink complexity ever justifies it.
 *
 * Log level is controlled by env: LOG_LEVEL = error | warn | info | debug.
 * Defaults to 'info' in production and 'debug' in everything else.
 */

const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 } as const
type LogLevel = keyof typeof LEVELS

const configured: LogLevel = (() => {
  const raw = (process.env.LOG_LEVEL ?? '').toLowerCase()
  if (raw === 'error' || raw === 'warn' || raw === 'info' || raw === 'debug') return raw
  return process.env.NODE_ENV === 'production' ? 'info' : 'debug'
})()

const threshold = LEVELS[configured]

function emit(level: LogLevel, msg: string, fields?: Record<string, unknown>): void {
  if (LEVELS[level] > threshold) return
  const line = JSON.stringify({
    t:     new Date().toISOString(),
    level,
    msg,
    ...fields,
  })
  if (level === 'error' || level === 'warn') process.stderr.write(line + '\n')
  else                                       process.stdout.write(line + '\n')
}

export const logger = {
  error: (msg: string, fields?: Record<string, unknown>) => emit('error', msg, fields),
  warn:  (msg: string, fields?: Record<string, unknown>) => emit('warn',  msg, fields),
  info:  (msg: string, fields?: Record<string, unknown>) => emit('info',  msg, fields),
  debug: (msg: string, fields?: Record<string, unknown>) => emit('debug', msg, fields),
}

export type Logger = typeof logger
