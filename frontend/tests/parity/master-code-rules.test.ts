import { describe, expect, it } from 'vitest'
import { masterCodeInputSchema } from '#shared/schemas/master-code'

/**
 * Parity test — Validation rules
 *
 * เทียบ Zod schema กับ Yii2 `rules()` ของ models/TypeCheck.php:29-33
 * และ models/OpenTime.php:29-33 ซึ่งเหมือนกันทุกบรรทัด:
 *
 *   [['code'], 'integer'],
 *   [['desc'], 'string', 'max' => 255],
 *
 * แต่ละเคสระบุผลลัพธ์ที่ Yii2 ให้ไว้ในคอลัมน์ `yii2` เพื่อให้ตรวจย้อนได้
 */

interface Case {
  name: string
  input: { code: unknown; desc: unknown }
  /** ผลของ $model->validate() ในระบบเดิม */
  yii2Valid: boolean
  /** ค่าที่ถูกบันทึกลง DB ในระบบเดิม (เมื่อ valid) */
  yii2Stored?: { code: number | null; desc: string | null }
}

const CASES: Case[] = [
  {
    name: 'ค่าปกติ — code เป็นตัวเลข desc เป็นข้อความไทย',
    input: { code: 1, desc: 'รถยนต์นั่งส่วนบุคคลไม่เกิน 7 คน' },
    yii2Valid: true,
    yii2Stored: { code: 1, desc: 'รถยนต์นั่งส่วนบุคคลไม่เกิน 7 คน' },
  },
  {
    name: 'code เป็น numeric string — Yii2 integer validator ยอมรับแล้ว cast เป็น int',
    input: { code: '25', desc: 'รถบรรทุก' },
    yii2Valid: true,
    yii2Stored: { code: 25, desc: 'รถบรรทุก' },
  },
  {
    name: 'code ติดลบ — Yii2 pattern /^\\s*[+-]?\\d+\\s*$/ ยอมรับ',
    input: { code: '-3', desc: 'ทดสอบ' },
    yii2Valid: true,
    yii2Stored: { code: -3, desc: 'ทดสอบ' },
  },
  {
    name: 'code มีช่องว่างหน้าหลัง — Yii2 pattern อนุญาต \\s',
    input: { code: '  7  ', desc: 'ทดสอบ' },
    yii2Valid: true,
    yii2Stored: { code: 7, desc: 'ทดสอบ' },
  },
  {
    name: 'ทั้ง code และ desc ว่าง — ไม่มี rule required จึงบันทึกได้',
    input: { code: '', desc: '' },
    yii2Valid: true,
    yii2Stored: { code: null, desc: null },
  },
  {
    name: 'ทั้งสองเป็น null — บันทึกได้เช่นกัน',
    input: { code: null, desc: null },
    yii2Valid: true,
    yii2Stored: { code: null, desc: null },
  },
  {
    name: 'desc ยาว 255 ตัวอักษรพอดี — ผ่าน',
    input: { code: 1, desc: 'ก'.repeat(255) },
    yii2Valid: true,
    yii2Stored: { code: 1, desc: 'ก'.repeat(255) },
  },
  {
    name: 'desc ยาว 256 ตัวอักษรไทย — Yii2 นับด้วย mb_strlen จึงไม่ผ่าน',
    input: { code: 1, desc: 'ก'.repeat(256) },
    yii2Valid: false,
  },
  {
    name: 'desc ผสมสระและวรรณยุกต์ 255 หน่วย — ต้องนับเท่ากับ mb_strlen',
    input: { code: 2, desc: 'เก้า'.repeat(63) + 'กขค' },
    yii2Valid: true,
    yii2Stored: { code: 2, desc: 'เก้า'.repeat(63) + 'กขค' },
  },
  {
    name: 'code เป็นทศนิยม — Yii2 integerOnly ปฏิเสธ',
    input: { code: '1.5', desc: 'ทดสอบ' },
    yii2Valid: false,
  },
  {
    name: 'code เป็นตัวอักษร — ปฏิเสธ',
    input: { code: 'abc', desc: 'ทดสอบ' },
    yii2Valid: false,
  },
  {
    name: 'code เป็นเลขไทย ๑๒๓ — Yii2 pattern ใช้ \\d แบบไม่ unicode จึงปฏิเสธ',
    input: { code: '๑๒๓', desc: 'ทดสอบ' },
    yii2Valid: false,
  },
]

describe('parity: validation rules ของ type_check / open_time', () => {
  for (const testCase of CASES) {
    it(testCase.name, () => {
      const result = masterCodeInputSchema.safeParse(testCase.input)

      expect(result.success).toBe(testCase.yii2Valid)

      if (result.success && testCase.yii2Stored) {
        expect(result.data).toEqual(testCase.yii2Stored)
      }
    })
  }

  it('ความยาว desc ที่ Zod นับ ต้องเท่ากับที่ mb_strlen ของ PHP นับ สำหรับข้อความไทย', () => {
    // ข้อความที่มีสระบน สระล่าง และวรรณยุกต์ — แต่ละตัวเป็น code point เดี่ยวใน BMP
    const thai = 'ที่นี่คือสถานตรวจสภาพรถ ตรอ. ณ จังหวัดปทุมธานี'
    // ค่าอ้างอิงจาก PHP: mb_strlen($thai, 'UTF-8')
    expect(thai.length).toBe(46)
  })
})
