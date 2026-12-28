import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { resolve4 } from 'node:dns/promises'

const root = process.env.TEST_URL || 'http://127.0.0.1:4173/'
const args = ['--enable-unsafe-swiftshader']
if (process.env.BROWSER_DNS === 'resolve') {
  const { hostname } = new URL(root)
  const [ip] = await resolve4(hostname)
  args.push('--host-resolver-rules=MAP ' + hostname + ' ' + ip)
}
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', args })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const snapshot = () =>
    page.evaluate(() => ({
      title: document.title,
      heading: document.querySelector('#faq h1').textContent,
      article: document.querySelector('#faq').innerHTML,
      canonical: document.querySelector('link[rel=canonical]').href,
      description: document.querySelector('meta[name=description]').content,
      og: [...document.querySelectorAll('meta[property^="og:"]')].map((m) => m.content),
      languages: [...document.querySelectorAll('link[hreflang]')].map((a) => a.href),
      structured: JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent),
      id: document.querySelector('#atlas').dataset.battle,
    }))
  const search = async (query) => {
    await page.click('#search')
    await page.fill('#query', query)
    await page.press('#query', 'Enter')
  }
  const path = 'battles/battle-of-changjin-reservoir/'
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 850 })
    await page.goto(root + 'fr/')
    await page.waitForSelector('#atlas.ready')
    const home = await snapshot()
    await search('bataille de chosin')
    await page.waitForURL(root + 'fr/' + path)
    await page.waitForSelector('#atlas[data-battle="Q277337"] #panel h2')
    const selected = await snapshot()
    assert.match(selected.title, /Chosin.*1950/)
    assert.match(selected.heading, /Chosin.*1950/)
    assert.ok(selected.canonical.endsWith('/fr/' + path))
    assert.equal(selected.languages.length, 12)
    assert.ok(selected.languages.every((url) => url.endsWith(path)))
    assert.equal(selected.structured['@graph'][0].url, selected.canonical)
    assert.ok(selected.og.includes(selected.canonical))
    assert.ok(selected.og.includes(selected.description))
    await page.click('#dismiss-panel')
    await page.waitForSelector('#atlas:not([data-battle])')
    assert.deepEqual(await snapshot(), home)
    await search('bataille de chosin')
    await page.waitForSelector('#atlas[data-battle="Q277337"]')
    await page.reload()
    await page.waitForSelector('#atlas.ready #panel h2')
    assert.deepEqual(await snapshot(), selected)
    await page.click('#language')
    await page.click('#menu a[lang=zh-Hans]')
    await page.waitForSelector('html[lang=zh-Hans] #atlas.ready #panel h2')
    const chinese = await snapshot()
    assert.match(chinese.title, /长津湖战役/)
    assert.ok(chinese.canonical.endsWith('/zh/' + path))
    await page.click('#dismiss-panel')
    await page.waitForSelector('#atlas:not([data-battle])')
    assert.ok((await snapshot()).canonical.endsWith('/zh/'))
    console.log(width, selected.title, selected.canonical, chinese.title, 'OK')
  }
  await page.goto(root + 'fr/')
  await page.waitForSelector('#atlas.ready')
  const gate = Promise.withResolvers()
  const started = Promise.withResolvers()
  await page.route(
    root + 'fr/' + path,
    async (route) => {
      started.resolve()
      await gate.promise
      await route.continue()
    },
    { times: 1 },
  )
  await search('bataille de chosin')
  await started.promise
  try {
    await page.click('#dismiss-panel')
    await search('H8eddd502a012')
    await page.waitForSelector('#atlas[data-battle="H8eddd502a012"]')
  } finally {
    gate.resolve()
  }
  await page.waitForLoadState('networkidle')
  const milestone = await snapshot()
  assert.match(milestone.title, /Hammurabi/)
  assert.ok(milestone.canonical.endsWith('h8eddd502a012/'))
  await page.reload()
  await page.waitForSelector('#atlas.ready #panel h2')
  assert.deepEqual(await snapshot(), milestone)
  console.log('Delayed response and packed milestone OK')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
