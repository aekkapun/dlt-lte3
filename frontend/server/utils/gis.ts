/**
 * DLT GIS Center (ArcGIS REST) — แผนที่ฐาน NOSTRA และสถานที่สำคัญ
 *
 * แทน Google Maps JavaScript API ที่ระบบเดิมใช้
 * token อยู่ฝั่ง server เท่านั้น — เบราว์เซอร์เรียกผ่าน `/api/gis/*`
 * โควตา 100,000 request/วัน **ต่อ service** จึงต้อง cache tile ทุกชั้น
 *
 * ฟังก์ชันที่ไม่แตะเครือข่ายอยู่ใน `shared/gis.ts` เพื่อให้ทดสอบได้โดยไม่ต้องบูต Nitro
 */
import {
  GIS_BASEMAP_SERVICE,
  GIS_LANDMARK_LAYER,
  buildLandmarkQuery,
  mapLandmarkFeatures,
  type EsriFeature,
  type LandmarkHit,
} from '#shared/gis'

export { GIS_BASEMAP_SERVICE, GIS_LANDMARK_LAYER }

export function gisConfigured(): boolean {
  const config = useRuntimeConfig()
  return Boolean(config.gisCenterUrl && config.gisCenterToken)
}

export function gisServiceUrl(servicePath: string): string {
  const config = useRuntimeConfig()
  const base = String(config.gisCenterUrl).replace(/\/+$/, '')
  return `${base}/api/map/${config.gisCenterToken}/arcgis/rest/services/${servicePath}`
}

export async function searchLandmarks(q: string, limit = 10): Promise<LandmarkHit[]> {
  const res = await dltFetch(`${gisServiceUrl(GIS_LANDMARK_LAYER)}/query`, {
    query: buildLandmarkQuery(q, limit),
    timeoutMs: 12_000,
  })

  if (!res.ok) throw new Error(`GIS Center HTTP ${res.status}`)

  const data = (await res.json()) as { features?: EsriFeature[]; error?: { message?: string } }
  if (data.error) throw new Error(data.error.message || 'GIS Center query error')

  return mapLandmarkFeatures(data.features)
}
