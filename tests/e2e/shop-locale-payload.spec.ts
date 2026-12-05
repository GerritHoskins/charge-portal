import { expect, test } from '@playwright/test'

// WP-29: the shop downloads the whole global locale. Portal-only strings (`triage.*`, `stations.live.*`) pushed
// `/_i18n/<hash>/de/messages.json` from 4,133 B to 9,771 B and cost the CCS listing an extra round trip (LCP).
// They now load with the portal pages that use them. The cap is human-confirmed (2026-12-05).
const SHOP_LOCALE_BODY_CAP = 4_400

type Messages = Record<string, { triage?: unknown, stations?: { live?: unknown } } | undefined>

test('the shop locale payload carries no portal-only strings and stays under its cap', async ({ page, request }) => {
  const localeUrls = new Set<string>()
  page.on('request', (req) => {
    const url = new URL(req.url())
    if (url.pathname.startsWith('/_i18n/') && url.pathname.endsWith('/messages.json')) localeUrls.add(url.href)
  })

  const document = await page.goto('/shop/c/wallboxes?connector=ccs')
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', '')
  await page.waitForLoadState('networkidle')

  // Installed i18n loads messages through runtime imports in development; the separate
  // messages.json transport (what Lighthouse measures) only exists in production.
  if ((await document!.text()).includes('/_nuxt/@vite/client')) {
    expect(localeUrls.size).toBe(0)
    test.skip(true, 'messages.json is a production transport; run against the production server')
  }

  expect(localeUrls.size, 'production must request its locale JSON').toBe(1)
  const deUrl = new URL([...localeUrls][0]!)
  expect(deUrl.pathname).toMatch(/^\/_i18n\/[^/]+\/de\/messages\.json$/)

  for (const locale of ['de', 'en']) {
    const url = new URL(deUrl.pathname.replace('/de/', `/${locale}/`), deUrl)
    const response = await request.get(url.href, { headers: { 'accept-encoding': 'identity' } })
    expect(response.status(), url.pathname).toBe(200)
    const body = await response.body()
    expect(body.byteLength, `${url.pathname} body bytes`).toBeLessThanOrEqual(SHOP_LOCALE_BODY_CAP)

    const messages = (JSON.parse(body.toString('utf8')) as Messages)[locale]
    expect(messages, url.pathname).toBeDefined()
    expect(messages!.triage, `${locale}: triage.*`).toBeUndefined()
    expect(messages!.stations?.live, `${locale}: stations.live.*`).toBeUndefined()
  }
})
