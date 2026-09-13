<?php

namespace app\modules\api;

use Yii;
use yii\base\InvalidConfigException;

/**
 * JWT HS256 ขนาดเล็ก — ไม่ต้องเพิ่ม composer dependency
 *
 * HS256 คือ HMAC-SHA256 + base64url ตรงตามมาตรฐาน RFC 7519
 * ฝั่ง Nuxt ตรวจสอบด้วยไลบรารี `jose` โดยใช้ secret เดียวกัน
 *
 * secret มาจาก environment variable `DLT_API_JWT_SECRET` เท่านั้น
 * (กฎข้อ 10: ห้าม hardcode credential)
 */
class Jwt
{
    /** อายุ token (วินาที) — 8 ชั่วโมงเท่ากับหนึ่งวันทำการ */
    const TTL_SECONDS = 28800;

    /**
     * @return string
     * @throws InvalidConfigException
     */
    public static function getSecret()
    {
        $secret = getenv('DLT_API_JWT_SECRET');

        if ($secret === false || strlen($secret) < 32) {
            throw new InvalidConfigException(
                'ต้องกำหนด environment variable DLT_API_JWT_SECRET ความยาวอย่างน้อย 32 ตัวอักษร'
            );
        }

        return $secret;
    }

    public static function getIssuer()
    {
        $issuer = getenv('DLT_API_JWT_ISSUER');

        return $issuer === false || $issuer === '' ? 'DLT_INSPECTION_LOCATOR' : $issuer;
    }

    /**
     * เข้ารหัสแบบ base64url (RFC 4648 §5) — ไม่มี padding
     *
     * @param string $data
     * @return string
     */
    private static function base64UrlEncode($data)
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }

    /**
     * สร้าง JWT ที่เซ็นด้วย HS256
     *
     * @param array $claims claim เพิ่มเติมของแอป
     * @param int|null $ttlSeconds
     * @return array{token: string, expiresIn: int}
     * @throws InvalidConfigException
     */
    public static function issue(array $claims, $ttlSeconds = null)
    {
        $ttl = $ttlSeconds === null ? self::TTL_SECONDS : (int) $ttlSeconds;
        $now = time();

        $header = ['alg' => 'HS256', 'typ' => 'JWT'];

        $payload = array_merge($claims, [
            'iss' => self::getIssuer(),
            'iat' => $now,
            'nbf' => $now,
            'exp' => $now + $ttl,
        ]);

        $segments = [
            self::base64UrlEncode(json_encode($header, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)),
            self::base64UrlEncode(json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)),
        ];

        $signingInput = implode('.', $segments);
        $signature = hash_hmac('sha256', $signingInput, self::getSecret(), true);
        $segments[] = self::base64UrlEncode($signature);

        return [
            'token' => implode('.', $segments),
            'expiresIn' => $ttl,
        ];
    }

    /**
     * ตรวจสอบลายเซ็นและอายุของ token
     *
     * @param string $token
     * @return array|null คืน payload เมื่อถูกต้อง, null เมื่อไม่ถูกต้อง
     */
    public static function verify($token)
    {
        $parts = explode('.', (string) $token);

        if (count($parts) !== 3) {
            return null;
        }

        list($headerB64, $payloadB64, $signatureB64) = $parts;

        try {
            $expected = hash_hmac('sha256', $headerB64 . '.' . $payloadB64, self::getSecret(), true);
        } catch (InvalidConfigException $e) {
            Yii::error($e->getMessage(), __METHOD__);
            return null;
        }

        // เทียบแบบ constant-time ป้องกัน timing attack
        if (!hash_equals(self::base64UrlEncode($expected), $signatureB64)) {
            return null;
        }

        $payload = json_decode(base64_decode(strtr($payloadB64, '-_', '+/')), true);

        if (!is_array($payload)) {
            return null;
        }

        $now = time();

        if (isset($payload['exp']) && $now >= (int) $payload['exp']) {
            return null;
        }

        if (isset($payload['nbf']) && $now < (int) $payload['nbf']) {
            return null;
        }

        if (isset($payload['iss']) && $payload['iss'] !== self::getIssuer()) {
            return null;
        }

        return $payload;
    }
}
