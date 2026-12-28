import { packPath, unpack, eventRoute } from './scripts/page-pack.mjs'

// Static assets (including established landing pages) are served first.
export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const path = url.pathname.slice(1)
    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 })
    if (eventRoute.test(path + '/')) {
      url.pathname += '/'
      return Response.redirect(url, 301)
    }
    if (!eventRoute.test(path)) return new Response('Not found', { status: 404 })
    const asset = await env.ASSETS.fetch(new URL('/' + packPath(path), url).href)
    if (!asset.ok) return new Response('Not found', { status: 404 })
    const pack = await new Response(asset.body.pipeThrough(new DecompressionStream('gzip'))).json()
    const html = unpack(pack, path)
    if (!html) return new Response('Not found', { status: 404 })
    const headers = new Headers({
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
    })
    for (const key of [
      'Content-Security-Policy',
      'Referrer-Policy',
      'Permissions-Policy',
      'X-Content-Type-Options',
      'X-Frame-Options',
    ]) {
      if (asset.headers.has(key)) headers.set(key, asset.headers.get(key))
    }
    return new Response(request.method === 'HEAD' ? null : html, { headers })
  },
}
