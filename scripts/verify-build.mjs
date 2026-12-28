import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { pathToFileURL } from 'node:url'
import { parseEnv } from 'node:util'

const workerDir = '.cloudflare/output/v1/workers/default'
const output = workerDir + '/assets'
// A static-only deployment can contain every shard but return 404 for its URLs.
const config = JSON.parse(readFileSync(workerDir + '/worker.config.json', 'utf8'))
assert.equal(config.env?.ASSETS?.type, 'assets')
assert.ok(config.manifest?.mainModule, 'Missing Worker entrypoint')
const { default: worker } = await import(
  pathToFileURL(workerDir + '/bundle/' + config.manifest.mainModule).href
)
const env = {
  ASSETS: {
    async fetch(url) {
      const path = new URL(url).pathname
      assert.match(path, /^\/prerender\/[a-z]{2}\/\d+\.bin$/)
      return new Response(readFileSync(output + path))
    },
  },
}
const read = (path) => readFileSync(output + '/' + path, 'utf8')
import { packPath, unpack, eventRoute } from './page-pack.mjs'
import { guides } from './battle-guides.ts'
import { mapCopy } from '../src/map-copy.ts'
import { eventPath } from '../src/event-url.ts'
const events = JSON.parse(gunzipSync(readFileSync(output + '/data/battles/events.bin')))
const languages = JSON.parse(readFileSync('src/locales/languages.json', 'utf8'))
const codes = Object.keys(languages)
for (const [id, translations] of Object.entries(guides)) {
  for (const code of Object.keys(translations))
    assert.ok(codes.includes(code), id + ' unknown locale ' + code)
}
const prefix = (c) => (c === 'en' ? '' : c + '/')
const root = new URL(read('robots.txt').match(/Sitemap: (.*)sitemap.xml/)[1])
const locations = (file) => {
  const xml = read(file)
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
  assert.ok(Buffer.byteLength(xml) < 50 * 1024 * 1024 && urls.length <= 50000)
  assert.equal(new Set(urls).size, urls.length)
  return new Set(urls)
}
assert.deepEqual(locations('sitemap.xml'), new Set(codes.map((c) => root.href + 'sitemap-' + c + '.xml')))
const paths = new Map(events.map((e) => [eventPath(e), e.id]))
assert.equal(paths.size, events.length)
const allLinks = new Set()
let count = 0
for (const code of codes) {
  const urls = locations('sitemap-' + code + '.xml')
  const groups = new Map()
  const index = prefix(code)
  assert.equal(urls.size, events.length + 1)
  for (const path of ['', ...paths.keys()]) {
    const key = index + path
    assert.ok(urls.has(root.href + key), key)
    const file = key + 'index.html'
    if (!path || existsSync(output + '/' + file)) check(key, read(file), path, code)
    else {
      assert.match(key, eventRoute)
      const shard = packPath(key)
      if (!groups.has(shard)) groups.set(shard, [])
      groups.get(shard).push([key, path])
    }
  }
  // Exercise both route families through the built Worker in every language.
  for (const family of ['events/', 'battles/']) {
    const key = [...groups.values()].flat().find(([, path]) => path.startsWith(family))?.[0]
    assert.ok(key, family)
    const response = await worker.fetch(new Request(new URL('/' + key, root)), env)
    assert.equal(response.status, 200, key)
    assert.ok((await response.text()).includes('rel="canonical" href="' + root.href + key + '"'), key)
  }
  for (const [shard, group] of groups) {
    const pack = JSON.parse(gunzipSync(readFileSync(output + '/' + shard)))
    assert.equal(Object.keys(pack.pages).length, group.length)
    for (const [key, path] of group) check(key, unpack(pack, key), path, code)
  }
}
for (const link of allLinks) {
  const local = new URL(link, root).pathname.slice(root.pathname.length)
  if (eventRoute.test(local)) assert.ok(paths.has(local.replace(/^[a-z]{2}\//, '')), link)
  else assert.ok(existsSync(output + '/' + local), link)
}
function check(key, page, path, language) {
  count++
  const url = { href: root.href + key }
  const file = key + 'index.html'
  assert.ok(page, file)
  assert.doesNotMatch(page, /\{(?:polities|records|snapshots|count)\}/, file)
  assert.ok(page.includes('<link rel="canonical" href="' + url.href + '">'), file)
  assert.ok(page.includes('hreflang="zh-Hans"') && page.includes('hreflang="en"'))
  assert.ok(page.includes('type="module"') && page.includes('.css'))
  const structured = JSON.parse(page.match(/application\/ld\+json">([^<]+)<\/script>/)[1])
  assert.equal(structured['@graph'][0].url, url.href)
  assert.equal(page.match(/<h1>/g)?.length, 1)
  if (file === 'index.html') {
    assert.match(page, /<title>Country History [^<]+ \| Chronomap<\/title>/)
    assert.match(page, /<h1>Country History [^<]+<\/h1>/)
    assert.match(
      page,
      /<meta name="description" content="Interactive map · Chronomap — Explore country history /,
    )
    assert.match(page, /property="og:title" content="Country History /)
    const website = structured['@graph'].find((item) => item['@type'] === 'WebSite')
    assert.equal(website.name, 'Country History')
    assert.equal(website.alternateName, 'ChronoAtlas')
    assert.equal(website.url, url.href)
  }
  const feature = mapCopy[language][0] + ' · Chronomap'
  assert.ok(page.includes('href="#atlas">' + feature), key)
  assert.ok(structured['@graph'][0].description.includes(feature), key)
  if (!path) {
    assert.ok(page.includes(' | Chronomap</title>'), key)
    assert.equal(structured['@graph'][1].mainEntity.length, 9)
    assert.match(
      structured['@graph'][1].mainEntity.at(-1).acceptedAnswer.text,
      /oldfashiondeveloper\/country-in-history-org.*PR/,
    )
  }
  assert.equal(page.match(/<link rel="alternate"/g).length, 12)
  assert.ok(page.includes('https://github.com/oldfashiondeveloper/country-in-history-org'))
  assert.ok(
    page.includes('MIT-NO-Claude') && !page.replaceAll('channelUuid=undefined', '').includes('undefined'),
    file,
  )
  assert.ok(!page.includes('{count}'))
  if (path) {
    assert.ok(page.includes('data-battle="' + paths.get(path) + '"'), key)
    const record = structured['@graph'][0]
    assert.ok(page.includes(' | ' + feature + '</title>'), key)
    const guide = guides[paths.get(path)]?.[language]
    if (guide) {
      assert.equal(record.headline, guide.title)
      assert.deepEqual(
        record.articleSection,
        guide.sections.map(([heading]) => heading),
      )
      for (const [heading, body] of guide.sections) {
        const escape = (text) =>
          text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
        assert.ok(
          heading && body && page.includes('<h2>' + escape(heading) + '</h2><p>' + escape(body) + '</p>'),
          key,
        )
      }
    }
    assert.equal(record['@type'], 'Article')
    assert.ok(record.description && record.citation.length, key)
    assert.ok(
      record.citation.every((url) => url.startsWith('https://')),
      key,
    )
    for (const code of codes) {
      const lang = code === 'zh' ? 'zh-Hans' : code
      assert.ok(page.includes('hreflang="' + lang + '" href="' + root.href + prefix(code) + path + '"'), key)
    }
  }
  for (const link of page.matchAll(/(?:href|src)="(\/[^"]+)"/g)) allLinks.add(link[1])
}
assert.deepEqual(
  gunzipSync(readFileSync(output + '/data/battles/events.bin')),
  readFileSync('public/data/battles/index.json'),
)
// A populated title file is only useful if the runtime will actually use it.
for (const code of Object.keys(languages)) {
  const titles = JSON.parse(readFileSync('public/data/labels/' + code + '.json', 'utf8'))
  const { names } = JSON.parse(gunzipSync(readFileSync(output + '/data/locale/' + code + '.bin')))
  for (const event of events) {
    const text = (code === 'zh' && event.zh) || names[event.id] || event.name
    assert.equal(text, titles[event.id], 'Incorrect bundled title for ' + code + ' ' + event.id)
  }
}
console.log('Verified all event names in', Object.keys(languages).length, 'production locales.')
const revisions = readdirSync(output + '/releases')
assert.equal(revisions.length, 1)
assert.match(revisions[0], /^[0-9a-f]{16}$/)
for (const name of readdirSync(output + '/data', { recursive: true }).filter((name) =>
  name.endsWith('.bin'),
)) {
  const versioned = output + '/releases/' + revisions[0] + '/data/' + name
  assert.ok(readFileSync(versioned).equals(readFileSync(output + '/data/' + name)), versioned)
}
const secrets = existsSync('.env')
  ? Object.entries(parseEnv(readFileSync('.env', 'utf8')))
      .filter(([k, v]) => k.startsWith('CLOUDFLARE_') && v.length > 7)
      .map(([, v]) => v)
  : []
for (const file of readdirSync(output, { recursive: true, withFileTypes: true })) {
  if (!file.isFile()) continue
  assert.ok(!file.name.startsWith('.'))
  const buffer = readFileSync(file.parentPath + '/' + file.name)
  assert.ok(!secrets.some((value) => buffer.includes(value)), 'Unexpected credentials in the static bundle')
}
console.log('Validated', count, 'HTML pages, SEO metadata, local links and bundled files.')
