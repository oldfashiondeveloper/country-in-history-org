// Each shard contains a few dozen complete prerendered pages with a shared
// shell. Hash only the public pathname, without query or deployment prefix.
export function packPath(path) {
  let hash = 0
  for (const char of path) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0
  const lang = path.match(/^([a-z]{2})\//)?.[1] || 'en'
  return 'prerender/' + lang + '/' + (hash % 512) + '.bin'
}

export function unpack(pack, path) {
  if (!Object.hasOwn(pack.pages, path)) return null
  const [id, meta, info, footer] = pack.pages[path]
  const [head, body, atlas, tail, faq] = pack.shell
  return head + meta + body + id + atlas + info + faq + footer + tail
}

export const eventRoute = /^(?:[a-z]{2}\/)?(?:events|battles)\/[a-z0-9-]+\/$/
