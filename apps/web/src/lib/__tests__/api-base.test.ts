/// <reference types="bun" />
/**
 * Tests for the API base resolution. Production builds use a same-origin
 * path (/api) so the app works at any host address; dev uses an absolute URL.
 */
import { describe, expect, test } from 'bun:test'
import { absoluteApiBase, apiUploadUrl } from '../api-base'

const LAN = 'https://192.168.1.20:14857'

describe('absoluteApiBase', () => {
  test('resolves a relative base against the page origin', () => {
    expect(absoluteApiBase('/api', LAN)).toBe(`${LAN}/api`)
    expect(absoluteApiBase('/api/', 'https://kaizen-host:14857')).toBe('https://kaizen-host:14857/api')
  })

  test('keeps an absolute base as is', () => {
    expect(absoluteApiBase('http://localhost:14851', 'http://localhost:14850')).toBe('http://localhost:14851')
  })
})

describe('apiUploadUrl', () => {
  test('puts a stored upload path under a relative base path', () => {
    expect(apiUploadUrl('/uploads/1/a.jpg', '/api', LAN)).toBe(`${LAN}/api/uploads/1/a.jpg`)
  })

  test('works with an absolute dev base', () => {
    expect(apiUploadUrl('/uploads/1/a.jpg', 'http://localhost:14851', 'http://localhost:14850'))
      .toBe('http://localhost:14851/uploads/1/a.jpg')
  })

  test('accepts an absolute URL already under the API uploads tree', () => {
    expect(apiUploadUrl(`${LAN}/api/uploads/1/a.jpg`, '/api', LAN)).toBe(`${LAN}/api/uploads/1/a.jpg`)
  })

  test('rejects other hosts, protocol-relative URLs and paths outside uploads', () => {
    expect(apiUploadUrl('https://evil.example/uploads/1/a.jpg', '/api', LAN)).toBeNull()
    expect(apiUploadUrl('//evil.example/uploads/1/a.jpg', '/api', LAN)).toBeNull()
    expect(apiUploadUrl('/uploads/../auth/me', '/api', LAN)).toBeNull()
    expect(apiUploadUrl('/other/1/a.jpg', '/api', LAN)).toBeNull()
  })
})
