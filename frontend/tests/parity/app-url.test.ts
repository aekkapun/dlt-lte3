import { afterEach, describe, expect, it } from 'vitest'
import { appCookiePath, appPath } from '../../server/utils/app-url'

/**
 * deploy ใต้ path ย่อย (เช่น https://tss.dlt.go.th/qtb-map/) — URL ที่ server สร้างและ path ของ cookie
 */

const globalScope = globalThis as unknown as Record<string, unknown>

function withBase(baseURL: string | undefined) {
  globalScope.useRuntimeConfig = () => ({ app: { baseURL } })
}

afterEach(() => {
  delete globalScope.useRuntimeConfig
})

describe('appPath', () => {
  it.each([
    ['/', '/api/public/photos/1', '/api/public/photos/1'],
    [undefined, '/api/public/photos/1', '/api/public/photos/1'],
    ['/qtb-map/', '/api/public/photos/1?size=thumb', '/qtb-map/api/public/photos/1?size=thumb'],
    ['/qtb-map', '/api/files/photo/abc/thumbnail/x.jpg', '/qtb-map/api/files/photo/abc/thumbnail/x.jpg'],
  ])('base %s + %s', (base, path, expected) => {
    withBase(base)
    expect(appPath(path)).toBe(expected)
  })
})

describe('appCookiePath', () => {
  it('root ใช้ /', () => {
    withBase('/')
    expect(appCookiePath()).toBe('/')
    withBase(undefined)
    expect(appCookiePath()).toBe('/')
  })

  it('path ย่อยไม่มี / ท้าย เพื่อให้ cookie ใช้ได้ทั้ง /qtb-map และ /qtb-map/...', () => {
    withBase('/qtb-map/')
    expect(appCookiePath()).toBe('/qtb-map')
  })
})
