import { joinURL } from 'ufo'
import type * as Leaflet from 'leaflet'
import {
  GIS_ATTRIBUTION,
  GIS_MAX_NATIVE_ZOOM,
  GIS_MAX_ZOOM,
  GIS_TILE_URL,
} from '#shared/gis'

/**
 * แผนที่ของกรม — Leaflet + แผนที่ฐาน NOSTRA จาก DLT GIS Center
 *
 * แทน `useGoogleMaps()` เดิม ข้อดีที่ได้:
 *  - ไม่มี API key อยู่ฝั่ง client เลย (token ของ GIS Center อยู่หลัง `/api/gis/tile`)
 *  - ไม่ต้องโหลดสคริปต์จากโดเมนภายนอก
 *
 * Leaflet แตะ `window` ตั้งแต่ตอน import จึงต้องโหลดแบบ dynamic ฝั่ง client เท่านั้น
 *
 * ⚠️ ห้ามผูก `:class` / `:style` แบบ dynamic บน element ที่ส่งให้ `L.map()`
 *    Vue จะเขียนทับคลาสที่ Leaflet ใส่ไว้แล้ว tile จะหายไป — ให้ใส่ขนาดที่ wrapper แทน
 */

export type LeafletModule = typeof Leaflet

let leafletPromise: Promise<LeafletModule> | null = null

export function useDltMap() {
  // tile ถูกโหลดโดย Leaflet โดยตรง ไม่ผ่าน $fetch — ต้องต่อ base path (เช่น /qtb-map/) เอง
  const tileUrl = joinURL(useRuntimeConfig().app.baseURL || '/', GIS_TILE_URL)

  function loadLeaflet(): Promise<LeafletModule> {
    if (import.meta.server) {
      return Promise.reject(new Error('Leaflet ใช้ได้เฉพาะฝั่ง client'))
    }

    leafletPromise ??= import('leaflet').then(
      (mod) => ((mod as { default?: LeafletModule }).default ?? mod) as LeafletModule,
    )

    return leafletPromise
  }

  /**
   * ชั้นแผนที่ฐานของกรม — ผ่าน proxy ฝั่ง server
   * `onError` ถูกเรียกเมื่อโหลด tile ไม่สำเร็จ (เช่น ยังไม่ได้ตั้ง token หรือ GIS Center ล่ม)
   */
  function createBasemap(L: LeafletModule, onError?: () => void): Leaflet.TileLayer {
    const layer = L.tileLayer(tileUrl, {
      maxNativeZoom: GIS_MAX_NATIVE_ZOOM,
      maxZoom: GIS_MAX_ZOOM,
      minZoom: 5,
      attribution: GIS_ATTRIBUTION,
    })

    if (onError) layer.on('tileerror', onError)

    return layer
  }

  /** หมุดสีม่วง DLT — ใช้ divIcon เพราะรูป marker มาตรฐานของ Leaflet หา path ไม่เจอเมื่อผ่าน bundler */
  function createPinIcon(L: LeafletModule): Leaflet.DivIcon {
    return L.divIcon({
      className: 'dlt-map-pin',
      html: '<span aria-hidden="true"></span>',
      iconSize: [30, 42],
      iconAnchor: [15, 42],
      popupAnchor: [0, -38],
    })
  }

  return { loadLeaflet, createBasemap, createPinIcon }
}
