import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { jwtVerify } from 'jose'

/**
 * Parity test — Auth bridge
 *
 * ตรวจว่า token ที่ Yii2 (`modules/api/Jwt.php`) ออกให้ ถูกยอมรับโดย
 * ตัวตรวจฝั่ง Nitro (`server/utils/auth.ts` ซึ่งใช้ไลบรารี jose)
 *
 * นี่คือจุดเชื่อมที่ Phase 1 ทั้งหมดพึ่งพา — ถ้า encoding ต่างกันแม้แต่ไบต์เดียว
 * ผู้ใช้จะ login ไม่ได้ทั้งระบบ จึงต้องทดสอบข้ามภาษาจริง ไม่ใช่ทดสอบแต่ละฝั่งแยกกัน
 *
 * ข้ามการทดสอบอัตโนมัติเมื่อไม่มี PHP ในเครื่อง (เช่น CI ที่ไม่ได้ติดตั้ง)
 */

const here = dirname(fileURLToPath(import.meta.url))
const jwtPhpPath = resolve(here, '../../../modules/api/Jwt.php')

const SECRET = 'parity-test-secret-value-at-least-32-chars-long'
const ISSUER = 'DLT_INSPECTION_LOCATOR'

function phpAvailable(): boolean {
  try {
    execFileSync('php', ['-v'], { stdio: 'pipe' })
    return true
  } catch {
    return false
  }
}

/** เรียก Jwt::issue() ของจริงจาก PHP แล้วคืน token ที่ได้ */
function issueTokenWithPhp(claimsJson: string): string {
  const script = `
    <?php
    putenv('DLT_API_JWT_SECRET=${SECRET}');
    putenv('DLT_API_JWT_ISSUER=${ISSUER}');

    // โหลดเฉพาะคลาส Jwt โดยไม่ต้อง bootstrap Yii ทั้งเฟรมเวิร์ก
    $source = file_get_contents(${JSON.stringify(jwtPhpPath)});
    $source = preg_replace('/^<\\?php/', '', $source, 1);
    $source = str_replace('namespace app\\\\modules\\\\api;', '', $source);
    $source = str_replace('use Yii;', '', $source);
    $source = str_replace('use yii\\\\base\\\\InvalidConfigException;', 'class InvalidConfigException extends \\\\Exception {}', $source);
    $source = str_replace('Yii::error($e->getMessage(), __METHOD__);', '', $source);
    eval($source);

    $issued = Jwt::issue(json_decode(${JSON.stringify(claimsJson)}, true));
    echo $issued['token'];
  `

  return execFileSync('php', ['-r', script.replace(/^\s*<\?php/, '')], {
    encoding: 'utf8',
  }).trim()
}

describe.skipIf(!phpAvailable())('parity: JWT ที่ Yii2 ออก ต้องผ่านการตรวจของ Nitro', () => {
  const key = new TextEncoder().encode(SECRET)

  it('token ปกติ — jose ตรวจผ่านและอ่าน claim ได้ครบ', async () => {
    const token = issueTokenWithPhp(
      JSON.stringify({
        uid: 42,
        username: 'somchai.k',
        role: 99,
        fullName: 'นายสมชาย ขยันดี',
        offLocCode: '1001',
        offLocDesc: 'สำนักงานขนส่งกรุงเทพมหานคร พื้นที่ 1',
      }),
    )

    const { payload, protectedHeader } = await jwtVerify(token, key, {
      issuer: ISSUER,
      algorithms: ['HS256'],
    })

    expect(protectedHeader.alg).toBe('HS256')
    expect(payload.uid).toBe(42)
    expect(payload.role).toBe(99)
    expect(payload.username).toBe('somchai.k')
    // ชื่อภาษาไทยต้องรอดผ่าน JSON_UNESCAPED_UNICODE → base64url → jose
    expect(payload.fullName).toBe('นายสมชาย ขยันดี')
    expect(payload.offLocDesc).toBe('สำนักงานขนส่งกรุงเทพมหานคร พื้นที่ 1')
    expect(payload.iss).toBe(ISSUER)
  })

  it('claim ที่มีสระและวรรณยุกต์ครบชุด ต้องไม่ผิดเพี้ยน', async () => {
    const fullName = 'นางสาวปิ่นแก้ว ญาณวุฒิ์ ก-ฮ ๐๑๒๓ เ แ โ ใ ไ ่ ้ ๊ ๋ ์'
    const token = issueTokenWithPhp(
      JSON.stringify({ uid: 1, username: 'x', role: 10, fullName, offLocCode: null, offLocDesc: null }),
    )

    const { payload } = await jwtVerify(token, key, { issuer: ISSUER, algorithms: ['HS256'] })

    expect(payload.fullName).toBe(fullName)
    expect(payload.offLocCode).toBeNull()
  })

  it('token ที่ถูกแก้ไข ต้องถูกปฏิเสธ', async () => {
    const token = issueTokenWithPhp(
      JSON.stringify({ uid: 1, username: 'x', role: 10, fullName: 'ก', offLocCode: null, offLocDesc: null }),
    )

    const [header, payload, signature] = token.split('.')
    // สลับ role เป็น 99 โดยไม่แก้ลายเซ็น
    const tampered = Buffer.from(
      JSON.stringify({
        ...JSON.parse(Buffer.from(payload!, 'base64url').toString('utf8')),
        role: 99,
      }),
      'utf8',
    ).toString('base64url')

    await expect(
      jwtVerify(`${header}.${tampered}.${signature}`, key, {
        issuer: ISSUER,
        algorithms: ['HS256'],
      }),
    ).rejects.toThrow()
  })

  it('secret ที่ไม่ตรงกัน ต้องถูกปฏิเสธ', async () => {
    const token = issueTokenWithPhp(
      JSON.stringify({ uid: 1, username: 'x', role: 10, fullName: 'ก', offLocCode: null, offLocDesc: null }),
    )

    const wrongKey = new TextEncoder().encode('another-secret-that-is-also-32-chars-long!!')

    await expect(
      jwtVerify(token, wrongKey, { issuer: ISSUER, algorithms: ['HS256'] }),
    ).rejects.toThrow()
  })
})
