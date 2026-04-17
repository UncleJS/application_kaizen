// @ts-nocheck
/**
 * generate-pdfs.ts
 *
 * Converts docs/*.mdx → /app/exports/*.pdf using Playwright / Chromium.
 * Run via the shell wrapper:  ./scripts/generate-pdfs.sh
 * Or directly in-container:  podman exec kaizen-dev bun run --filter '@kaizen/web' generate-pdfs
 *
 * After generation, copy PDFs to host:
 *   podman cp kaizen-dev:/app/exports/. ./exports/
 *
 * Orphan-prevention strategy
 * ──────────────────────────
 *   • break-after: avoid   on every heading (heading never ends a page alone)
 *   • .no-break wrapper    keeps heading + its first following block on the
 *                          same page — satisfies "≥ 3 rows after a heading"
 *   • orphans / widows: 3  prevents short paragraph leaders / tails
 */

import { chromium } from '@playwright/test'
import { readFileSync, mkdirSync } from 'fs'
import { join, resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

// ── Path resolution ───────────────────────────────────────────────────────────
// import.meta.dir is a Bun extension; fall back to fileURLToPath for compat.
const SCRIPT_DIR  = (typeof import.meta.dir !== 'undefined')
  ? import.meta.dir
  : dirname(fileURLToPath(import.meta.url))

const DOCS_DIR    = resolve(SCRIPT_DIR, '../../../docs')    // project root/docs
const EXPORTS_DIR = resolve(SCRIPT_DIR, '../../../exports') // project root/exports

// ── Doc manifest ─────────────────────────────────────────────────────────────

const DOCS = [
  { file: '01-introduction-to-tps.mdx',            out: 'tps-guide-01-introduction.pdf'   },
  { file: '02-two-pillars-jit-jidoka.mdx',          out: 'tps-guide-02-two-pillars.pdf'    },
  { file: '03-kaizen-philosophy.mdx',               out: 'tps-guide-03-kaizen.pdf'         },
  { file: '04-three-ms-muda-muri-mura.mdx',         out: 'tps-guide-04-three-ms.pdf'       },
  { file: '05-value-stream-mapping.mdx',            out: 'tps-guide-05-vsm.pdf'            },
  { file: '06-five-s.mdx',                          out: 'tps-guide-06-five-s.pdf'         },
  { file: '07-a3-problem-solving.mdx',              out: 'tps-guide-07-a3.pdf'             },
  { file: '08-standard-work-visual-management.mdx', out: 'tps-guide-08-standard-work.pdf'  },
  { file: '09-kpis-measurement.mdx',                out: 'tps-guide-09-kpis.pdf'           },
  { file: '10-running-kaizen-event.mdx',            out: 'tps-guide-10-kaizen-event.pdf'   },
  { file: 'glossary.mdx',                           out: 'glossary.pdf'                    },
]

// ── Slugify ───────────────────────────────────────────────────────────────────
// Must produce IDs that match the #anchor hrefs used in each MDX ToC.
// e.g. "Origins and Context" → "origins-and-context"

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')   // strip non-ASCII punctuation (kanji, brackets…)
    .replace(/\s+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '')
}

// ── Inline markdown → HTML ────────────────────────────────────────────────────

function processInline(raw) {
  // 1. Escape bare & that are not already HTML entities
  let s = raw.replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);)/g, '&amp;')
  // 2. Links: [text](href) — ToC anchors, back-to-top, external URLs
  s = s.replace(/\[([^\]]+)\]\(([^)]*)\)/g, (_, text, href) => {
    if (!href) return `<span class="badge-label">${text}</span>`
    return `<a href="${href}">${text}</a>`
  })
  // 3. Bold **text**
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  // 4. Italic *text* (not adjacent to another *)
  s = s.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>')
  return s
}

// ── Block parser ──────────────────────────────────────────────────────────────

function parseMdx(mdx) {
  const lines = mdx.split('\n')
  let title = ''
  let start = 0

  // Strip YAML frontmatter; extract title
  if (lines[0]?.trim() === '---') {
    const fmEnd = lines.findIndex((l, i) => i > 0 && l.trim() === '---')
    if (fmEnd > 0) {
      for (let i = 1; i < fmEnd; i++) {
        const m = lines[i].match(/^title:\s*"?(.+?)"?\s*$/)
        if (m) title = m[1]
      }
      start = fmEnd + 1
    }
  }

  const blocks = []
  let i = start

  while (i < lines.length) {
    const line = lines[i]

    // Skip badge image lines  [![alt](img)](url)
    if (line.trim().startsWith('[![')) { i++; continue }

    // Blank line
    if (line.trim() === '') { i++; continue }

    // Horizontal rule (post-frontmatter `---`)
    if (/^---+\s*$/.test(line)) {
      blocks.push({ type: 'hr' })
      i++
      continue
    }

    // ATX heading  # … through ######
    const hm = line.match(/^(#{1,6})\s+(.+)$/)
    if (hm) {
      const level = hm[1].length
      const text  = hm[2].trim()
      blocks.push({ type: 'heading', level, text, id: slugify(text) })
      i++
      continue
    }

    // Blockquote — consume all consecutive `> …` lines
    if (line.startsWith('>')) {
      const bqLines = []
      while (i < lines.length && lines[i].startsWith('>')) {
        bqLines.push(lines[i].replace(/^>\s?/, ''))
        i++
      }
      blocks.push({ type: 'blockquote', lines: bqLines })
      continue
    }

    // Unordered list  - item  or  * item
    if (/^[-*]\s/.test(line)) {
      const items = []
      while (i < lines.length && /^[-*]\s/.test(lines[i])) {
        items.push(lines[i].replace(/^[-*]\s+/, ''))
        i++
      }
      blocks.push({ type: 'ulist', items })
      continue
    }

    // Ordered list  1. item
    if (/^\d+\.\s/.test(line)) {
      const items = []
      while (i < lines.length && /^\d+\.\s/.test(lines[i])) {
        items.push(lines[i].replace(/^\d+\.\s+/, ''))
        i++
      }
      blocks.push({ type: 'olist', items })
      continue
    }

    // GFM table  | col | col |
    if (line.startsWith('|')) {
      const tableLines = []
      while (i < lines.length && lines[i].startsWith('|')) {
        tableLines.push(lines[i])
        i++
      }
      if (tableLines.length >= 2) {
        const parseRow = r => r.split('|').slice(1, -1).map(c => c.trim())
        const headers  = parseRow(tableLines[0])
        const rows     = tableLines.slice(2).map(parseRow) // skip separator row
        blocks.push({ type: 'table', headers, rows })
      }
      continue
    }

    // Paragraph — accumulate until block boundary
    const paraLines = []
    while (i < lines.length) {
      const l = lines[i]
      if (l.trim() === '') break
      if (
        /^#{1,6}\s/.test(l)   ||
        l.startsWith('>')     ||
        /^[-*]\s/.test(l)     ||
        /^\d+\.\s/.test(l)    ||
        l.startsWith('|')     ||
        /^---+\s*$/.test(l)   ||
        l.trim().startsWith('[![')
      ) break
      paraLines.push(l)
      i++
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join(' ') })
    }
  }

  return { title, blocks }
}

// ── Callout variant map (heading text → CSS class) ───────────────────────────
const CALLOUT_VARIANT: Record<string, string> = {
  'key principles':     'blue',
  'common mistakes':    'amber',
  'in the application': 'green',
  'further reading':    'purple',
}

// ── Emoji → SVG icon replacement (blockquote content lines) ──────────────────
// Georgia/Times have no emoji glyphs — replace known emoji with inline SVG.

const SVG_LIGHTBULB = `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#555" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;margin-right:4px;"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>`
const SVG_WARNING    = `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#555" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;margin-right:4px;"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12" y2="17.01"/></svg>`

function stripLeadingEmoji(line: string): { svg: string; text: string } {
  const cp = line.codePointAt(0)
  if (cp === 0x1F4A1) return { svg: SVG_LIGHTBULB, text: line.slice(2).trimStart() } // 💡 surrogate pair
  if (cp === 0x26A0)  return { svg: SVG_WARNING,   text: line.slice(line[1] === '\uFE0F' ? 2 : 1).trimStart() } // ⚠️
  return { svg: '', text: line }
}

// ── Single-block renderer ─────────────────────────────────────────────────────

function renderBlock(block, calloutVariant = '') {
  switch (block.type) {
    case 'heading': {
      const tag = `h${block.level}`
      const partMatch = block.text.match(/^Part (\d+)/i)
      const isLaterPart = partMatch && parseInt(partMatch[1]) > 1
      const style = isLaterPart ? ' style="break-before:page;page-break-before:always;"' : ''
      return `<${tag} id="${block.id}"${style}>${processInline(block.text)}</${tag}>`
    }

    case 'paragraph': {
      const cleaned = block.text.replace(/^\u23f1\ufe0f?\s*/, '')
      if (cleaned !== block.text) {
        const clockSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#888" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;margin-right:4px;"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`
        return `<p class="reading-time">${clockSvg}${processInline(cleaned)}</p>`
      }
      return `<p>${processInline(block.text)}</p>`
    }

    case 'blockquote': {
      const nonEmpty = block.lines.map(l => l.trim()).filter(Boolean)
      // Content-based override: plain blockquotes not under a known H2 section get
      // border-primary (≈ blue-500, #3b82f6) — matching the web app's <blockquote> style.
      // "Thinking pattern" blocks and formula definitions (bold text containing =) both
      // render as plain <blockquote> in the web app, so both get 'blue' here.
      let effectiveVariant = calloutVariant
      if (!effectiveVariant && nonEmpty.length > 0 && /^\*\*Thinking pattern:/i.test(nonEmpty[0])) {
        effectiveVariant = 'blue'
      }
      if (!effectiveVariant && nonEmpty.length === 1 && /^\*\*[^*]+=.+\*\*$/.test(nonEmpty[0])) {
        effectiveVariant = 'blue'
      }
      const cls = effectiveVariant ? ` ${effectiveVariant}` : ''
      // List-style callout: - item or * item (NOT **bold** which also starts with *)
      if (nonEmpty.length > 0 && nonEmpty.every(l => /^[-*]\s/.test(l))) {
        const items = nonEmpty
          .map(l => `<li>${processInline(l.replace(/^[-*]\s+/, ''))}</li>`)
          .join('')
        return `<div class="callout${cls}"><ul>${items}</ul></div>`
      }
      // Paragraph-style callout: strip leading emoji, inject SVG icon
      const paras = nonEmpty.map(l => {
        const { svg, text } = stripLeadingEmoji(l)
        return `<p>${svg}${processInline(text)}</p>`
      }).join('')
      return `<div class="callout${cls}">${paras}</div>`
    }

    case 'ulist': {
      const items = block.items.map(it => `<li>${processInline(it)}</li>`).join('')
      return `<ul>${items}</ul>`
    }

    case 'olist': {
      const items = block.items.map(it => `<li>${processInline(it)}</li>`).join('')
      return `<ol>${items}</ol>`
    }

    case 'table': {
      const ths = block.headers.map(h => `<th>${processInline(h)}</th>`).join('')
      const trs = block.rows
        .map(row => `<tr>${row.map(c => `<td>${processInline(c)}</td>`).join('')}</tr>`)
        .join('')
      return `<table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`
    }

    case 'hr':
      return '<hr>'

    default:
      return ''
  }
}

// ── Block-sequence renderer (orphan-prevention wrapping) ─────────────────────
//
// For every heading, we collect up to the next 2 content blocks (skipping hr
// and heading boundaries) and wrap them all in:
//   <div class="no-break">…</div>
//
// This keeps: heading + subtitle line + first body paragraph together on the
// same page, satisfying the "≥ 3 lines of text after a heading" rule.
// Combined with `break-after: avoid` on headings and `orphans: 3` on
// paragraphs, a heading is never stranded at the bottom of a page.

function renderBlocks(blocks) {
  const parts = []
  let i = 0
  let lastH2 = ''  // tracks the most recent H2 heading for callout variant lookup

  while (i < blocks.length) {
    const block = blocks[i]

    // Track last H2 heading text for callout variant resolution
    if (block.type === 'heading' && block.level === 2) {
      lastH2 = block.text.toLowerCase().trim()
    }

    if (block.type === 'heading') {
      const inner = [renderBlock(block)]
      let advance = 1

      // Consume up to 2 following content blocks into the no-break group
      for (let lookahead = 1; lookahead <= 2; lookahead++) {
        const candidate = blocks[i + lookahead]
        if (!candidate || candidate.type === 'hr' || candidate.type === 'heading') break
        const variant = candidate.type === 'blockquote' ? (CALLOUT_VARIANT[lastH2] ?? '') : ''
        inner.push(renderBlock(candidate, variant))
        advance = lookahead + 1
      }

      if (inner.length > 1) {
        parts.push(`<div class="no-break">${inner.join('\n')}</div>`)
      } else {
        parts.push(inner[0])
      }
      i += advance
    } else {
      const variant = block.type === 'blockquote' ? (CALLOUT_VARIANT[lastH2] ?? '') : ''
      parts.push(renderBlock(block, variant))
      i++
    }
  }

  return parts.join('\n')
}

// ── Print HTML template ───────────────────────────────────────────────────────

function buildPrintHtml(title, bodyHtml) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${title}</title>
  <style>
    /* ── Reset ────────────────────────────────────────────────────────── */
    *, *::before, *::after { box-sizing: border-box; }

    /* ── Page size (margins set via Playwright pdf() options) ─────────── */
    @page { size: A4; }

    /* ── Base typography ──────────────────────────────────────────────── */
    html, body {
      font-family: Georgia, 'Noto Serif CJK JP', 'Noto Sans CJK JP', 'Times New Roman', serif;
      font-size: 11pt;
      line-height: 1.65;
      color: #111;
      background: #fff;
      margin: 0;
      padding: 0;
    }

    /* ── Headings ─────────────────────────────────────────────────────── */
    h1 {
      font-size: 20pt;
      font-weight: bold;
      margin: 0 0 0.5em;
      padding-bottom: 0.3em;
      border-bottom: 2px solid #111;
      break-after: avoid;
      page-break-after: avoid;
    }
    h2 {
      font-size: 14pt;
      font-weight: bold;
      margin: 2em 0 0.4em;
      break-after: avoid;
      page-break-after: avoid;
    }
    h3 {
      font-size: 12pt;
      font-weight: bold;
      font-style: italic;
      margin: 1.6em 0 0.35em;
      break-after: avoid;
      page-break-after: avoid;
    }
    h4 {
      font-size: 11pt;
      font-weight: bold;
      margin: 1.4em 0 0.3em;
      break-after: avoid;
      page-break-after: avoid;
    }

    /* ── Orphan / widow prevention ────────────────────────────────────── */
    /*
     * .no-break wraps heading + immediately-following block.
     * break-inside: avoid keeps them on the same page, so a heading
     * is never stranded at the bottom with fewer than ~3 rows after it.
     */
    .no-break {
      break-inside: avoid;
      page-break-inside: avoid;
    }

    /* ── Body text ────────────────────────────────────────────────────── */
    p {
      margin: 0 0 0.75em;
      orphans: 3;
      widows: 3;
    }

    /* ── Lists ────────────────────────────────────────────────────────── */
    ul, ol {
      margin: 0.3em 0 0.75em 1.5em;
      padding: 0;
      orphans: 3;
      widows: 3;
    }
    li {
      margin-bottom: 0.3em;
      orphans: 3;
      widows: 3;
    }
    li p { margin: 0; }

    /* ── Tables ───────────────────────────────────────────────────────── */
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 0.6em 0 0.9em;
      font-size: 10pt;
    }
    thead {
      break-after: avoid;
      page-break-after: avoid;
    }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th {
      text-align: left;
      padding: 5px 8px;
      border-top: 2px solid #111;
      border-bottom: 2px solid #111;
      font-weight: bold;
      background: #f4f4f4;
    }
    td {
      padding: 4px 8px;
      border-bottom: 1px solid #ccc;
      vertical-align: top;
    }

    /* ── Callout boxes (from blockquotes) ─────────────────────────────── */
    .callout {
      border-left: 3px solid #555;
      background: #f7f7f7;
      padding: 0.55em 0.9em 0.55em 1em;
      margin: 0.5em 0 0.85em;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .callout.blue   { border-left-color: #3b82f6; }
    .callout.amber  { border-left-color: #f59e0b; }
    .callout.green  { border-left-color: #22c55e; }
    .callout.purple { border-left-color: #a855f7; }
    .callout.indigo { border-left-color: #6366f1; }
    .callout p            { margin: 0 0 0.35em; }
    .callout p:last-child  { margin: 0; }
    .callout ul,
    .callout ol           { margin: 0; padding-left: 1.2em; }
    .callout li           { margin-bottom: 0.25em; }
    .reading-time         { font-style: italic; color: #888; font-size: 10pt; }

    /* ── Horizontal rule ──────────────────────────────────────────────── */
    hr {
      border: none;
      border-top: 1px solid #ccc;
      margin: 0.9em 0;
    }

    /* ── Links ────────────────────────────────────────────────────────── */
    a { color: #111; text-decoration: none; }

    /* Internal anchor links — subtle underline; navigable in PDF viewers */
    a[href^="#"] {
      color: #333;
      text-decoration: underline;
      text-decoration-color: #bbb;
      text-underline-offset: 2px;
    }

    /* Back-to-top links — de-emphasised but still functional */
    a[href="#table-of-contents"] {
      font-size: 9pt;
      color: #888;
    }

    /* ── Inline formatting ────────────────────────────────────────────── */
    strong { font-weight: bold; }
    em     { font-style: italic; }

    /* ── Badge label fallback (empty-href badges) ─────────────────────── */
    .badge-label {
      font-size: 8pt;
      background: #eee;
      padding: 1px 4px;
      border-radius: 2px;
      font-family: monospace;
    }
  </style>
</head>
<body>
${bodyHtml}
</body>
</html>`
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  mkdirSync(EXPORTS_DIR, { recursive: true })

  const browser = await chromium.launch({
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  })
  const page = await browser.newPage()

  console.log(`\nGenerating PDFs → ${EXPORTS_DIR}\n`)

  for (const { file, out } of DOCS) {
    const mdxPath = join(DOCS_DIR, file)
    const outPath = join(EXPORTS_DIR, out)

    const mdx = readFileSync(mdxPath, 'utf-8')
    const { title: docTitle, blocks } = parseMdx(mdx)
    const bodyHtml = renderBlocks(blocks)
    const html     = buildPrintHtml(docTitle || file, bodyHtml)

    await page.setContent(html, { waitUntil: 'networkidle' })

    await page.pdf({
      path:                outPath,
      format:              'A4',
      printBackground:     true,
      displayHeaderFooter: true,
      headerTemplate:      '<div></div>',
      footerTemplate: `
        <div style="
          width:100%; display:flex; justify-content:space-between;
          font-family:Georgia,serif; font-size:8pt; color:#999;
          padding:0 2.5cm;
        ">
          <span style="flex:1"></span>
          <span style="flex:1;text-align:center">
            <span class="pageNumber"></span> / <span class="totalPages"></span>
          </span>
          <span style="flex:1;text-align:right;font-style:italic">${docTitle}</span>
        </div>`,
      margin: { top: '2.5cm', bottom: '2.5cm', left: '2.5cm', right: '2cm' },
    })

    console.log(`  ✓  ${out}`)
  }

  await browser.close()
  console.log(`\n✔  All ${DOCS.length} PDFs written to ${EXPORTS_DIR}\n`)
}

main().catch(err => {
  console.error('\n✖  PDF generation failed:', err)
  process.exit(1)
})
