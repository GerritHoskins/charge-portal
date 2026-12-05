import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// WP-29: the shop loads the whole global locale, so portal-only strings there cost the shop a round trip
// (CCS listing LCP). `triage.*` and `stations.live.*` live in scoped catalogues that only the portal pages
// using them import; key paths stay identical, so template calls do not change.

type Tree = { [key: string]: string | Tree }
const LOCALES = ['de', 'en'] as const
// The production body of `/_i18n/<hash>/<locale>/messages.json` (human-confirmed cap, 2026-12-05).
const SHOP_LOCALE_BODY_CAP = 4_400

const read = (path: string): Tree => JSON.parse(readFileSync(path, 'utf8'))

const SCOPED = {
  triage: { pages: ['app/pages/portal/triage/index.vue', 'app/pages/portal/triage/[id].vue'], path: ['triage'] },
  'stations-live': { pages: ['app/pages/portal/stations/index.vue'], path: ['stations', 'live'] },
} as const

const at = (tree: Tree, path: readonly string[]): unknown =>
  path.reduce<unknown>((node, part) => (node as Tree | undefined)?.[part], tree)

describe.each(LOCALES)('global %s catalogue', (locale) => {
  const global = read(`i18n/locales/${locale}.json`)

  it('has no portal-only triage or live-station strings', () => {
    expect(global.triage).toBeUndefined()
    expect(at(global, ['stations', 'live'])).toBeUndefined()
  })

  it('keeps the rest of the stations namespace and the global triage nav entry', () => {
    expect(at(global, ['stations', 'title'])).toEqual(expect.any(String))
    expect(at(global, ['nav', 'triage'])).toEqual(expect.any(String))
  })

  it(`stays within the ${SHOP_LOCALE_BODY_CAP} B shop locale cap`, () => {
    expect(Buffer.byteLength(JSON.stringify(global))).toBeLessThanOrEqual(SHOP_LOCALE_BODY_CAP)
  })
})

describe.each(Object.entries(SCOPED))('scoped %s catalogue', (name, { pages, path }) => {
  it.each(LOCALES)('exists for %s and holds only its own key path', (locale) => {
    const file = `i18n/scoped/${name}.${locale}.json`
    expect(existsSync(file), file).toBe(true)
    const tree = read(file)
    // Exactly one branch per level down to the moved namespace: nothing global leaks in.
    let node: unknown = tree
    for (const part of path) {
      expect(Object.keys(node as Tree)).toEqual([part])
      node = (node as Tree)[part]
    }
    expect(Object.keys(node as Tree).length).toBeGreaterThan(0)
  })

  it.each(pages)('is used through a local i18n scope by %s', (page) => {
    const source = readFileSync(page, 'utf8')
    expect(source).toMatch(/useI18n\(\{[^}]*useScope: 'local'/)
    for (const locale of LOCALES) expect(source).toContain(`i18n/scoped/${name}.${locale}.json`)
  })
})
