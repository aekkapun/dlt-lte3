/** แทน SiteController::actionLogout() — ลบ cookie ฝั่ง server */
export default defineApiHandler(async (event) => {
  const config = useRuntimeConfig()
  const user = await getAuthUser(event)

  deleteCookie(event, config.authCookieName, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  })

  if (user) {
    console.info(
      JSON.stringify({
        level: 'info',
        ts: new Date().toISOString(),
        ip: getClientIp(event),
        event: 'logout',
        userId: user.id,
        username: user.username,
      }),
    )
  }

  return { success: true }
})
