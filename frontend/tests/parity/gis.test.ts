import { describe, expect, it } from 'vitest'
import {
  GIS_MAX_NATIVE_ZOOM,
  arcgisLiteral,
  buildLandmarkQuery,
  mapLandmarkFeatures,
  parseTileCoords,
} from '#shared/gis'

/**
 * DLT GIS Center — ส่วนที่ทดสอบได้โดยไม่ต้องต่อเครือข่าย
 */

describe('parseTileCoords — กันไม่ให้ proxy ถูกใช้เผาโควตา', () => {
  it('รับพิกัดที่อยู่ในช่วงของระดับซูม', () => {
    expect(parseTileCoords('11', '945', '1595')).toEqual({ z: 11, y: 945, x: 1595 })
    expect(parseTileCoords('0', '0', '0')).toEqual({ z: 0, y: 0, x: 0 })
  })

  it('ปฏิเสธ x หรือ y ที่เกิน 2^z', () => {
    expect(parseTileCoords('2', '4', '0')).toBeNull()
    expect(parseTileCoords('2', '0', '4')).toBeNull()
  })

  it(`ปฏิเสธซูมเกิน ${GIS_MAX_NATIVE_ZOOM} ซึ่ง service คืนภาพว่าง`, () => {
    expect(parseTileCoords(String(GIS_MAX_NATIVE_ZOOM), '0', '0')).not.toBeNull()
    expect(parseTileCoords(String(GIS_MAX_NATIVE_ZOOM + 1), '0', '0')).toBeNull()
  })

  it.each([
    ['-1', '0', '0'],
    ['1.5', '0', '0'],
    ['1', '0x1', '0'],
    ['1', '0', '../0'],
    [undefined, '0', '0'],
    ['1', '', '0'],
    ['1', '0', '12345678'],
  ])('ปฏิเสธค่าที่ไม่ใช่จำนวนเต็มบวก (%s/%s/%s)', (z, y, x) => {
    expect(parseTileCoords(z, y, x)).toBeNull()
  })
})

describe('ค้นหาสถานที่สำคัญ (nostra_landmark layer 1)', () => {
  it('escape single quote ตามไวยากรณ์ ArcGIS', () => {
    expect(arcgisLiteral("O'Neil")).toBe("'O''Neil'")
    expect(arcgisLiteral("x' OR '1'='1")).toBe("'x'' OR ''1''=''1'")
  })

  it('สร้าง where ค้น name / altname / street และขอพิกัด WGS84', () => {
    const q = buildLandmarkQuery('ตรวจสภาพรถ', 5)

    expect(q.where).toBe(
      "(name LIKE '%ตรวจสภาพรถ%' OR altname LIKE '%ตรวจสภาพรถ%' OR street LIKE '%ตรวจสภาพรถ%')",
    )
    expect(q.outSR).toBe('4326')
    expect(q.resultRecordCount).toBe('5')
    expect(q.f).toBe('json')
  })

  it('แปลง feature เป็นผลลัพธ์ — x = lng, y = lat และข้ามรายการที่ไม่มีพิกัดหรือชื่อ', () => {
    const hits = mapLandmarkFeatures([
      // ตัวอย่างจริงจาก GIS Center เมื่อ 13 ก.ย. 2569
      {
        attributes: { name: 'สถานตรวจสภาพรถเอ.ดี. แม็กคานิก', street: 'ถนนสุขสวัสดิ์' },
        geometry: { x: 100.61302406601347, y: 13.704303604185169 },
      },
      { attributes: { name: '', altname: 'ชื่ออื่น', street: null }, geometry: { x: 100, y: 14 } },
      { attributes: { name: 'ไม่มีพิกัด' } },
      { attributes: { name: '' }, geometry: { x: 100, y: 14 } },
    ])

    expect(hits).toEqual([
      {
        name: 'สถานตรวจสภาพรถเอ.ดี. แม็กคานิก',
        street: 'ถนนสุขสวัสดิ์',
        label: 'สถานตรวจสภาพรถเอ.ดี. แม็กคานิก · ถนนสุขสวัสดิ์',
        lat: 13.704303604185169,
        lng: 100.61302406601347,
      },
      { name: 'ชื่ออื่น', street: null, label: 'ชื่ออื่น', lat: 14, lng: 100 },
    ])
  })

  it('ไม่มี features → คืนรายการว่าง', () => {
    expect(mapLandmarkFeatures(undefined)).toEqual([])
  })
})
