import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

type Tree = { [key: string]: string | Tree }

// Global catalogue plus the scoped ones (WP-29: `i18n/scoped/<name>.<locale>.json`, loaded only by the
// portal pages that use them). Together they are what a page can translate; a key defined twice fails.
const merge = (target: Tree, source: Tree, path = ''): Tree => {
  for (const [key, value] of Object.entries(source)) {
    const existing = target[key]
    if (typeof value === 'string' || existing === undefined) {
      if (existing !== undefined) throw new Error(`${path}${key} is defined twice`)
      target[key] = value
    } else if (typeof existing === 'string') {
      throw new Error(`${path}${key} is defined twice`)
    } else {
      merge(existing, value, `${path}${key}.`)
    }
  }
  return target
}
const load = (locale: string): Tree =>
  readdirSync('i18n/scoped')
    .filter((file) => file.endsWith(`.${locale}.json`))
    .reduce<Tree>(
      (tree, file) => merge(tree, JSON.parse(readFileSync(join('i18n/scoped', file), 'utf8'))),
      JSON.parse(readFileSync(`i18n/locales/${locale}.json`, 'utf8')),
    )

const flatten = (tree: Tree, prefix = ''): string[] =>
  Object.entries(tree).flatMap(([k, v]) => (typeof v === 'string' ? [prefix + k] : flatten(v, `${prefix}${k}.`)))

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]))

const de = flatten(load('de')).sort()
const en = flatten(load('en')).sort()

describe('i18n catalogues', () => {
  it('de and en define exactly the same keys', () => {
    expect(en).toEqual(de)
  })

  it('no message is empty', () => {
    const empty = (tree: Tree): string[] => flatten(tree).filter((k) => !k.split('.').reduce<string | Tree>((n, p) => (n as Tree)[p]!, tree))
    expect([...empty(load('de')), ...empty(load('en'))]).toEqual([])
  })

  it('placeholders match between languages', () => {
    const value = (locale: string, key: string) => key.split('.').reduce<string | Tree>((n, p) => (n as Tree)[p]!, load(locale)) as string
    const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    for (const key of de) expect(holes(value('en', key)), key).toEqual(holes(value('de', key)))
  })

  it('every statically referenced key exists', () => {
    const files = walk('app').filter((f) => f.endsWith('.vue') || f.endsWith('.ts'))
    const used = files.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/\bt\('([a-zA-Z0-9_.-]+)'/g)].map((m) => m[1]!))
    expect(used.length).toBeGreaterThan(20)
    expect(used.filter((key) => !de.includes(key))).toEqual([])
  })
})
