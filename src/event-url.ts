import legacy from './legacy-slugs.json' with { type: 'json' }
import type { Battle } from './model'

// The original featured pages own their published slugs. New routes carry the
// permanent catalog ID so that adding a namesake never changes an existing URL.
export function eventPath(e: Battle) {
  const slug = e.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-$/, '')
  if (Object.hasOwn(legacy, e.id)) return 'battles/' + legacy[e.id as keyof typeof legacy] + '/'
  const section = e.kind === 'milestone' || e.kind === 'birth' ? 'events/' : 'battles/'
  const label = slug.replace(/^-/, '').slice(0, 96).replace(/-$/, '')
  return section + (label ? label + '-' : '') + e.id.toLowerCase() + '/'
}

export function aliases(e: Battle, lang: string) {
  const alternate = lang === 'zh' ? e.wikiZh : lang === 'en' ? e.wiki : undefined
  if (lang === 'fr' && e.id === 'Q277337') return 'Bataille de Chosin'
  return alternate && alternate !== e.name && alternate !== e.zh ? alternate : ''
}
