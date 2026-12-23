const SITE = 'Fantasy Football Score Predictor'

function setMeta(attr: 'name' | 'property', key: string, content: string) {
  document.querySelector(`meta[${attr}="${key}"]`)?.setAttribute('content', content)
}

/** Set the tab title and the description that search engines and link previews read. */
export function setPageMeta(page: string, description: string) {
  const title = `${page} · ${SITE}`
  document.title = title
  setMeta('name', 'description', description)
  setMeta('property', 'og:title', title)
  setMeta('property', 'og:description', description)
  setMeta('name', 'twitter:title', title)
  setMeta('name', 'twitter:description', description)
}
