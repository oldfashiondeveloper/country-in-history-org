// Reuse the same localized content as a direct visit without restarting the globe.
const metadata = [
  'title',
  'meta[name="description"]',
  'link[rel="canonical"]',
  'link[rel="alternate"][hreflang]',
  'meta[property^="og:"]',
  'script[type="application/ld+json"]',
].join(',')

function snapshot(doc: Document) {
  const article = doc.querySelector('article#faq')
  const canonical = doc.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!article || !canonical || !doc.title) throw Error('Incomplete atlas page')
  return {
    path: new URL(canonical.href).pathname,
    id: doc.getElementById('atlas')?.dataset.battle,
    lang: doc.documentElement.lang,
    head: Array.from(doc.head.querySelectorAll(metadata)),
    article,
  }
}

const initial = snapshot(document)
let home = initial.id ? undefined : initial
let current = initial
let pending: { path: string; controller: AbortController } | undefined

export async function syncPage(path: string, id?: string) {
  if (pending?.path === path) return
  pending?.controller.abort()
  pending = undefined
  if (current.path === path) return

  const request = { path, controller: new AbortController() }
  pending = request
  try {
    let page = path === initial.path ? initial : home?.path === path ? home : undefined
    if (!page) {
      const response = await fetch(path, { signal: request.controller.signal, mode: 'same-origin' })
      if (!response.ok) throw Error('HTTP ' + response.status)
      const html = await response.text()
      if (pending !== request) return
      page = snapshot(new DOMParser().parseFromString(html, 'text/html'))
      if (page.lang !== initial.lang || page.path !== path || page.id !== id)
        throw Error('Unexpected atlas page')
      if (!id) home = page
    }
    for (const node of current.head) node.remove()
    document.head.append(...page.head)
    current.article.replaceWith(page.article)
    const atlas = document.getElementById('atlas')!
    if (id) atlas.dataset.battle = id
    else delete atlas.dataset.battle
    current = page
  } catch (error) {
    if (!request.controller.signal.aborted) console.warn('Could not update page content', path, error)
  } finally {
    if (pending === request) pending = undefined
  }
}
