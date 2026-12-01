import DOMPurify from 'dompurify'
import { marked } from 'marked'

marked.setOptions({ gfm: true, breaks: false })

let hooksInstalled = false

function installHooks(): void {
  if (hooksInstalled) return
  hooksInstalled = true
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      node.setAttribute('target', '_blank')
      node.setAttribute('rel', 'noreferrer noopener')
    }
  })
}

/** Renders trusted-or-imported Markdown into sanitized HTML. */
export function renderMarkdown(markdown: string): string {
  installHooks()
  const html = marked.parse(markdown, { async: false })
  return DOMPurify.sanitize(html, { USE_PROFILES: { html: true } })
}
