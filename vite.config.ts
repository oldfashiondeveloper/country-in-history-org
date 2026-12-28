import { cloudflare } from '@cloudflare/vite-plugin'
import { mapCopy } from './src/map-copy.ts'
import { guides, connections, references } from './scripts/battle-guides.ts'
import { eventPath, aliases } from './src/event-url.ts'
import { coord } from './src/model.ts'
import { detailRows, type Details } from './src/event-details.ts'
import { localizedDetails, mapLabels, related, nearby } from './scripts/event-context.ts'
import { packPath, unpack, eventRoute } from './scripts/page-pack.mjs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { defineConfig, loadEnv } from 'vite'
import { readFileSync, mkdirSync, writeFileSync, readdirSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { locales, languages, tag, prefix, dateLabel, type Language } from './src/languages.ts'
import { translate } from './src/info.ts'
import type { Battle } from './src/model'

const data = readFileSync('public/data/battles/index.json')
const battles: Battle[] = JSON.parse(data.toString())
const load = (path: string) => JSON.parse(readFileSync(path, 'utf8'))
interface Translation {
  mapContext: string
  dict: Record<string, string>
  info: Parameters<typeof translate>[0]
  summaries: Record<string, string>
}
const translations = new Map<Language, Translation>()
const borderIndex: { name: string; from: number; to: number; chunk: number }[] = load(
  'public/data/borders/index.json',
)
const defaultYear = 1942
const defaultChunk = Math.max(
  ...borderIndex.filter((b) => b.from <= defaultYear && defaultYear <= b.to).map((b) => b.chunk),
)
const polityCount = new Set(borderIndex.map((row) => row.name)).size
const snapshotCount = new Set(borderIndex.map((row) => row.from)).size
const regionalAliases = Object.fromEntries(
  borderIndex.filter((row) => 'region' in row).map((row) => [row.name, '']),
)
const chineseNames = load('public/data/names.json')
for (const name in regionalAliases) regionalAliases[name] = chineseNames[name]
const claimLabels = load('scripts/claim-labels.json')
const context = load('public/data/label-context.json')
const dictionaries = new Map<Language, Record<string, string>>()
for (const code of locales) {
  translations.set(code, load('src/locales/' + code + '.json'))
  const names = code === 'zh' ? chineseNames : context[code]
  // Keep English and existing Chinese titles in the shared event pack only.
  const titles = code === 'en' ? {} : load('public/data/labels/' + code + '.json')
  if (code === 'zh') for (const e of battles) if (e.zh) delete titles[e.id]
  dictionaries.set(code, { ...names, ...titles, ...claimLabels[code] })
}
const highlights: Record<string, { en: string; zh: string; url: string }> = JSON.parse(
  readFileSync('public/data/highlights.json', 'utf8'),
)
const featured = battles.filter((b) => Object.hasOwn(highlights, b.id))
const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
const plain = (s: string) => s.replace(/<[^>]+>/g, '')
const slug = eventPath
const paths = new Map(battles.map((b) => [slug(b), b]))
if (paths.size !== battles.length) throw Error('Collision in event URLs')
const positions = new Map(battles.map((b, i) => [b.id, i]))
for (const id of [...Object.keys(guides), ...Object.keys(references), ...connections.flat()]) {
  if (!positions.has(id)) throw Error('Unknown battle guide reference ' + id)
}
const comparisons = new Map<string, Battle[]>()
for (const ids of connections) {
  for (const id of ids) {
    const others = ids.filter((other) => other !== id).map((other) => battles[positions.get(other)!])
    comparisons.set(id, [...new Set([...(comparisons.get(id) || []), ...others])])
  }
}
const series = related(battles)
const sites = nearby(battles)
const labels = mapLabels(battles)

export default defineConfig(async ({ mode, command }): Promise<import('vite').UserConfig> => {
  const mapped = await labels
  const env = loadEnv(mode, process.cwd(), 'SITE_')
  const site = new URL((env.SITE_URL || 'https://countryhistory.org').replace(/\/+$/, '') + '/')
  const base = site.pathname
  const en = site.href
  const robots = 'User-agent: *\nAllow: /\nSitemap: ' + en + 'sitemap.xml\n'
  const alternates = (suffix: string) =>
    [...locales, 'x-default' as const]
      .map((code) => {
        const attrs = `rel="alternate" hreflang="${code === 'x-default' ? code : tag(code)}" href="${en + (code === 'x-default' ? '' : prefix(code)) + suffix}"`
        return '<link ' + attrs + '>'
      })
      .join('')
  const xml = '<?xml version="1.0" encoding="UTF-8"?>'
  const ns = 'http://www.sitemaps.org/schemas/sitemap/0.9'
  const sitemap =
    xml +
    '<sitemapindex xmlns="' +
    ns +
    '">' +
    locales.map((code) => '<sitemap><loc>' + en + 'sitemap-' + code + '.xml</loc></sitemap>').join('\n') +
    '</sitemapindex>'
  const files: Record<string, Buffer | string> = {
    'robots.txt': robots,
    'license.txt': readFileSync('LICENSE'),
    'sitemap.xml': sitemap,
    'data/battles/events.bin': gzipSync(data, { level: 9 }),
    'data/claims.bin': gzipSync(readFileSync('public/data/claims.json'), { level: 9 }),
  }
  function summary(code: Language, id: string) {
    return translations.get(code)!.summaries[id]
  }
  const localized = new Map<Language, Record<string, Details>>()
  for (const code of locales) {
    const details = localizedDetails(code)
    localized.set(code, details)
    files['sitemap-' + code + '.xml'] =
      xml +
      '<urlset xmlns="' +
      ns +
      '">' +
      ['', ...paths.keys()]
        .map((path) => '<url><loc>' + en + prefix(code) + path + '</loc></url>')
        .join('\n') +
      '</urlset>'
    const records = Object.fromEntries(
      Object.entries(highlights).map(([id, h]) => [id, { summary: summary(code, id), url: h.url }]),
    )
    files['data/details/' + code + '.bin'] = gzipSync(JSON.stringify(details), { level: 9 })
    files['data/locale/' + code + '.bin'] = gzipSync(
      JSON.stringify({ names: dictionaries.get(code), highlights: records }),
      { level: 9 },
    )
  }
  // Deploy one content-addressed namespace for every mutually dependent
  // binary. Keep the original paths for existing links and older clients.
  const binaries = Object.entries(files).filter(([key]) => key.endsWith('.bin'))
  for (const file of readdirSync('public/data/borders').sort()) {
    if (file.endsWith('.bin'))
      binaries.push(['data/borders/' + file, readFileSync('public/data/borders/' + file)])
  }
  const digest = createHash('sha256')
  for (const [path, bytes] of binaries) digest.update(path).update(String(bytes.length)).update(bytes)
  const dataPrefix = 'releases/' + digest.digest('hex').slice(0, 16) + '/'
  for (const [path, bytes] of binaries) files[dataPrefix + path] = bytes

  const renderers = new Map(
    locales.map((code) => {
      const [mapLabel, , compare] = mapCopy[code]
      const feature = mapLabel + ' · Chronomap'
      const sentences = new Intl.Segmenter(code, { granularity: 'sentence' })
      const zh = code === 'zh'
      const locale = tag(code)
      const home = base + prefix(code)
      const translation = translations.get(code)!
      const t = translation.dict
      const dictionary = dictionaries.get(code)!
      const copy = translate(translation.info, {
        count: battles.length.toLocaleString(locale),
        records: borderIndex.length.toLocaleString(locale),
        snapshots: snapshotCount.toLocaleString(locale),
        polities: polityCount.toLocaleString(locale),
      })
      const date = (n: number) => dateLabel(code, n, translation?.dict.bce || 'BC')
      const name = (e: Battle) => {
        const label = (zh && e.zh) || dictionary[e.id] || e.name
        return e.kind === 'birth' ? t.birthTitle.replace('{name}', label) : label
      }
      const link = (e: Battle) => `<a href="${home + slug(e)}">${escape(name(e))} · ${date(e.year)}</a>`
      const links = (entries: Battle[]) => entries.map(link).join('')
      const faq =
        '<h2>' +
        copy.faq +
        '</h2>' +
        copy.items.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')
      const dictScript =
        code !== 'en'
          ? '<script type="application/json" id="translation">' +
            JSON.stringify(t).replaceAll('<', '\\u003c') +
            '</script>'
          : ''
      return [
        code,
        (entry?: Battle, packed = false) => {
          const suffix = entry ? slug(entry) : ''
          const url = en + prefix(code) + suffix
          const caution = entry?.kind === 'legend' ? t.traditional : entry?.uncertain ? t.uncertain : ''
          const years = entry
            ? date(entry.year) + (entry.end && entry.end !== entry.year ? ' – ' + date(entry.end) : '')
            : ''
          const heading = entry ? [name(entry), caution, years].filter(Boolean).join(' · ') : copy.heading
          const guide = entry && guides[entry.id]?.[code]
          const subject = guide?.title || heading
          const title = escape(entry ? subject + ' | ' + feature : copy.title)

          const war =
            entry && entry.war && !entry.war.startsWith('Template:') && entry.war !== entry.name
              ? (zh && entry.warZh) || dictionary[entry.war] || entry.war
              : ''
          const place = entry && mapped.get(entry.id)
          const label = place && (dictionary[place] || place)
          const location = entry
            ? (entry.approx ? t.near : t.location) +
              ' · ' +
              coord(entry.lat, 'lat') +
              ' · ' +
              coord(entry.lon, 'lon')
            : ''
          const alias = entry && aliases(entry, code)
          const kind = entry && t[entry.kind || 'battle']
          const overview = entry && summary(code, entry.id)
          const details = entry && localized.get(code)![entry.id]
          const narrative =
            entry && !overview && label
              ? translation.mapContext
                  .replace('{year}', date(entry.year))
                  .replace('{name}', () => name(entry))
                  .replace('{place}', () => label)
              : ''
          const summaryText = entry
            ? overview ||
              [
                heading,
                details?.eventDate || details?.eventStart,
                details?.sites || label,
                war,
                details?.participants &&
                  details.participants.length < 80 &&
                  t.participants + ' · ' + details.participants,
                !details?.sites && !label && location,
              ]
                .filter(Boolean)
                .join(' · ')
            : copy.desc
          const lead = guide
            ? sentences.segment(guide.sections[0][1]).containing(0)!.segment.trim()
            : summaryText
          const desc = guide ? lead + ' ' + feature : feature + ' — ' + lead
          const sources = entry
            ? [
                ...new Set(
                  [
                    ...(references[entry.id] || []),
                    highlights[entry.id]?.url,
                    entry.source,
                    zh && entry.wikiZh && 'https://zh.wikipedia.org/wiki/' + encodeURIComponent(entry.wikiZh),
                    entry.wiki &&
                      'https://en.wikipedia.org/wiki/' + encodeURIComponent(entry.wiki.replaceAll(' ', '_')),
                    /^Q\d+$/.test(entry.id) && 'https://www.wikidata.org/wiki/' + entry.id,
                  ].filter((v): v is string => !!v),
                ),
              ]
            : []
          const jsonld = {
            '@context': 'https://schema.org',
            '@graph': [
              entry
                ? {
                    '@type': 'Article',
                    headline: subject,
                    articleSection: guide?.sections.map(([label]) => label),
                    description: desc,
                    inLanguage: locale,
                    url,
                    citation: sources,
                    alternateName: alias || undefined,
                    spatialCoverage: {
                      '@type': 'Place',
                      geo: { '@type': 'GeoCoordinates', latitude: entry.lat, longitude: entry.lon },
                    },
                  }
                : {
                    '@type': 'WebApplication',
                    name: 'Country History',
                    alternateName: 'ChronoAtlas',
                    url,
                    description: desc,
                    applicationCategory: 'EducationalApplication',
                    operatingSystem: 'Any',
                    inLanguage: locale,
                  },
              ...(entry
                ? []
                : [
                    {
                      '@type': 'FAQPage',
                      mainEntity: copy.items.map(([name, answer]) => ({
                        '@type': 'Question',
                        name,
                        acceptedAnswer: { '@type': 'Answer', text: plain(answer) },
                      })),
                    },
                  ]),
              ...(!entry && code === 'en'
                ? [
                    {
                      '@type': 'WebSite',
                      name: 'Country History',
                      alternateName: 'ChronoAtlas',
                      url: en,
                    },
                  ]
                : []),
            ],
          }
          const meta = `<title>${title}</title><meta name="description" content="${escape(desc)}">
      <link rel="preload" as="fetch" crossorigin href="${base}maps/world-small.webp">
      <link rel="preload" as="fetch" crossorigin href="${base}${dataPrefix}data/borders/index.bin">
      <link rel="preload" as="fetch" crossorigin href="${base}${dataPrefix}data/locale/${code}.bin">
      <link rel="preload" as="fetch" crossorigin href="${base}${dataPrefix}data/battles/events.bin">
      <link rel="canonical" href="${url}">${alternates(suffix)}
      ${packed ? '' : dictScript}
      <meta property="og:site_name" content="Country History"><meta property="og:type" content="${entry ? 'article' : 'website'}"><meta property="og:url" content="${url}">
      <meta property="og:title" content="${title}"><meta property="og:description" content="${escape(desc)}">
      <script type="application/ld+json">${JSON.stringify(jsonld).replaceAll('<', '\\u003c')}</script>`
          let context = ''
          if (entry) {
            const index = positions.get(entry.id)!
            const facts = [
              kind,
              war,
              ...detailRows(details, t).map(([field, value]) => field + ' · ' + value),
              location,
              !narrative && label && t.mapLabel + ' (' + date(entry.year) + ') · ' + label,
              alias && t.alias + ' · ' + alias,
            ]
            const linked = comparisons.get(entry.id) || []
            const group = (series.get(entry.id) || []).filter((e) => !linked.includes(e))
            const close = sites
              .get(entry.id)!
              .filter((p) => !group.includes(p.event) && !linked.includes(p.event))
            const note =
              entry.uncertain && entry.end
                ? t.estimateNote
                : entry.kind === 'war' || entry.kind === 'campaign'
                  ? t.warNote
                  : ''
            context =
              '<p><a href="#atlas">' +
              escape(feature) +
              ' ↑</a></p>' +
              (overview || narrative ? '<p>' + escape(overview || narrative || '') + '</p>' : '') +
              '<p>' +
              facts
                .filter((v): v is string => !!v)
                .map(escape)
                .join('<br>') +
              '</p>' +
              (guide?.sections
                .map(([label, text]) => '<h2>' + escape(label) + '</h2><p>' + escape(text) + '</p>')
                .join('') || '') +
              (note ? '<p>' + escape(note) + '</p>' : '') +
              '<p>' +
              sources
                .map(
                  (src) =>
                    `<a href="${escape(src)}" rel="noopener" target="_blank">${t.source} · ${new URL(src).hostname} ↗</a>`,
                )
                .join(' · ') +
              ` · <a href="${home}">${copy.heading}</a></p>` +
              (linked.length ? '<nav><h2>' + compare + '</h2><div>' + links(linked) + '</div></nav>' : '') +
              (group.length
                ? '<nav><h2>' + escape(war || t.battles) + '</h2><div>' + links(group) + '</div></nav>'
                : '') +
              (close.length
                ? '<nav><h2>' +
                  t.nearby +
                  '</h2><div>' +
                  close
                    .map((p) => '<span>' + link(p.event) + (p.km ? ' · ≈ ' + p.km + ' km' : '') + '</span>')
                    .join('') +
                  '</div></nav>'
                : '') +
              '<nav><h2>' +
              t.time +
              '</h2><div>' +
              links(battles.slice(Math.max(0, index - 2), index + 3).filter((e) => e !== entry)) +
              '</div></nav>'
          } else {
            context =
              '<p><a href="#atlas">' +
              escape(feature) +
              ' ↑</a></p><p>' +
              escape(copy.desc) +
              '</p><nav><h2>' +
              copy.explore +
              '</h2><div>' +
              links(featured) +
              '</div></nav>'
          }
          const moments = entry
            ? ''
            : '<nav><h2>' +
              translation.dict.milestone +
              '</h2><div>' +
              battles
                .filter(
                  (e) =>
                    e.kind === 'milestone' &&
                    [-221, -6, 570, 622, 1494, 1803, 1912, 1949, 1957, 1989].includes(e.year),
                )
                .map(link)
                .join('') +
              '</div></nav>'
          const info = `<article id="faq"><h1>${escape(heading)}</h1>${context}${moments}${packed ? '' : faq}
      <footer><span>Country History · ChronoAtlas</span>${locales.map((c) => `<a href="${base + prefix(c) + suffix}" lang="${tag(c)}">${languages[c]}</a>`).join('')}<a href="#atlas">${copy.top} ↑</a></footer></article>`
          return { meta, info, dictScript, faq }
        },
      ] as const
    }),
  )
  const render = (code: Language, entry?: Battle) => renderers.get(code)!(entry)
  return {
    base,
    define: {
      __REGIONAL_ALIASES__: JSON.stringify(regionalAliases),
      __DEFAULT_YEAR__: defaultYear,
      __DEFAULT_CHUNK__: defaultChunk,
      __DATA_PREFIX__: JSON.stringify(dataPrefix),
      __ASSET_BYTES__: JSON.stringify({
        'maps/world-small.webp': statSync('public/maps/world-small.webp').size,
        ...Object.fromEntries(binaries.map(([path, bytes]) => [path, bytes.length])),
      }),
    },
    build: { target: 'es2022', outDir: '.cloudflare/output/v1/workers/default/assets' },
    plugins: [
      command === 'build' && cloudflare(),
      {
        name: 'atlas-static',
        applyToEnvironment: (environment) => environment.name === 'client',
        configurePreviewServer(server) {
          server.middlewares.use((req, res, next) => {
            const key = req.url?.split('?')[0].slice(base.length) || ''
            if (!eventRoute.test(key)) return next()
            const page = paths.get(key.replace(/^[a-z]{2}\//, ''))
            if (!page || highlights[page.id]) return next()
            const pack = JSON.parse(
              gunzipSync(readFileSync(resolve(server.config.build.outDir, packPath(key)))).toString(),
            )
            res.setHeader('Content-Type', 'text/html; charset=utf-8')
            res.end(unpack(pack, key))
          })
        },
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            const key = req.url?.split('?')[0].slice(base.length) || ''
            const code = locales.find((c) => c !== 'en' && key.startsWith(prefix(c))) ?? 'en'
            const page = key.slice(prefix(code).length)
            const battle = paths.get(page)
            if (battle || (code !== 'en' && (page === '' || page === 'index.html'))) {
              let template = readFileSync('index.html', 'utf8').replace('lang="en"', `lang="${tag(code)}"`)
              if (battle) template = template.replace('id="atlas"', `id="atlas" data-battle="${battle.id}"`)
              res.setHeader('Content-Type', 'text/html; charset=utf-8')
              res.end(await server.transformIndexHtml(base + 'index.html', template))
              return
            }
            if (!Object.hasOwn(files, key)) return next()
            res.setHeader(
              'Content-Type',
              key.endsWith('.bin')
                ? 'application/octet-stream'
                : key.endsWith('.xml')
                  ? 'application/xml'
                  : 'text/plain',
            )
            res.end(files[key])
          })
        },
        generateBundle() {
          for (const [fileName, source] of Object.entries(files))
            this.emitFile({ type: 'asset', fileName, source })
        },
        transformIndexHtml(html) {
          const id = html.match(/data-battle="(\w+)"/)?.[1]
          const { meta, info } = render(
            locales.find((code) => html.includes(`<html lang="${tag(code)}"`)) ?? 'en',
            battles.find((e) => e.id === id),
          )
          return html.replace('<!--meta-->', meta).replace('<!--articles-->', info)
        },
        // Reuse Vite's processed stylesheet and module links in all languages.
        writeBundle(options) {
          const page = readFileSync(resolve(options.dir || 'dist', 'index.html'), 'utf8')
          for (const code of locales) {
            const dir = resolve(options.dir || 'dist', prefix(code))
            const template = page
              .replace('<html lang="en"', `<html lang="${tag(code)}"`)
              .replace(/<title>[\s\S]*?<\/script>/, '<!--slot-->')
              .replace(/<article id="faq">[\s\S]*?<\/article>/, '<!--slot-->')
            const home = render(code)
            mkdirSync(dir, { recursive: true })
            writeFileSync(
              resolve(dir, 'index.html'),
              template.replace('<!--slot-->', () => home.meta).replace('<!--slot-->', () => home.info),
            )
            const shell = template
              .replace('id="atlas"', 'id="atlas" data-battle="<!--slot-->"')
              .split('<!--slot-->')
            // Shared strings occur verbatim in every localized page.
            shell[1] = home.dictScript + shell[1]
            shell.push(home.faq)
            if (shell.length !== 5) throw Error('Invalid page shell')
            const groups = new Map<string, Battle[]>()
            for (const [path, entry] of paths) {
              const key = packPath(prefix(code) + path)
              if (!groups.has(key)) groups.set(key, [])
              groups.get(key)!.push(entry)
            }
            for (const [key, group] of groups) {
              const pages: Record<string, string[]> = {}
              for (const entry of group) {
                const path = slug(entry)
                const { meta, info } = renderers.get(code)!(entry, true)
                const name = prefix(code) + path
                const footer = info.indexOf('<footer>')
                pages[name] = [entry.id, meta, info.slice(0, footer), info.slice(footer)]
                if (highlights[entry.id]) {
                  mkdirSync(resolve(dir, path), { recursive: true })
                  writeFileSync(resolve(dir, path, 'index.html'), unpack({ shell, pages }, name)!)
                  delete pages[name]
                }
              }
              const file = resolve(options.dir || 'dist', key)
              mkdirSync(resolve(file, '..'), { recursive: true })
              writeFileSync(file, gzipSync(JSON.stringify({ shell, pages }), { level: 1 }))
            }
          }
        },
      },
    ],
  }
})
