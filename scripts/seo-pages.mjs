// ─── scripts/seo-pages.mjs ────────────────────────────────────────────────────
// Runs after `vite build`. The app is a single-page app, so without this a search
// engine (or a WhatsApp / Telegram / Facebook link preview) that does not run
// JavaScript sees an empty page. This script writes real HTML for the public pages:
//
//     /              → dist/index.html              (text content added inside #root)
//     /calculator    → dist/calculator/index.html   (its own title, description, canonical)
//
// React replaces the text inside #root as soon as the app starts, so users still
// get the normal app. It fails the build loudly if a marker is missing, so the
// search tags can never be dropped silently.
// ─────────────────────────────────────────────────────────────────────────────
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'

const SITE = 'https://reselltrack.pro.et'
const DIST = 'dist'
const IMG  = `${SITE}/logo-full.png`

const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

// Readable before the app loads, replaced by the real app once it starts
const wrap = inner => `
<div style="max-width:720px;margin:0 auto;padding:32px 20px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;line-height:1.6;color:#0F172A;background:#fff">
${inner}
</div>
`

const pages = [
  {
    path: '/',
    file: `${DIST}/index.html`,
    body: wrap(`
  <h1>ResellTrack — sales, stock and profit for small shops</h1>
  <p>Record sales, manage stock, track customer debts and see your real profit — all in one app. It works offline and installs on your phone.</p>
  <h2>What you can do</h2>
  <ul>
    <li>Record sales with cash, transfer or split payments, including part-payments</li>
    <li>Manage stock by size or colour, with stock counts, adjustments and a full stock history</li>
    <li>Handle customer returns and refunds</li>
    <li>Track expenses, purchases by supplier, and money lent or borrowed</li>
    <li>See profit and loss, the margin on every sale, and your fast, slow and dead stock</li>
    <li>Keep working offline — your records sync when you are back online</li>
    <li>Use English or Amharic, with Ethiopian Birr (ETB) and other currencies</li>
  </ul>
  <p><a href="/calculator">Free price calculator</a> — work out your selling price, break-even and profit. No account needed.</p>`),
    // The home page's head already lives in index.html
    head: null,
  },
  {
    path: '/calculator',
    file: `${DIST}/calculator/index.html`,
    title: 'Free Price Calculator for Resellers &amp; Shops — ResellTrack',
    ogTitle: 'Free Price Calculator for Resellers & Shops — ResellTrack',
    desc: 'Free price calculator: find your selling price, profit margin, break-even units and revenue goal. No account needed.',
    ld: {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'ResellTrack Price Calculator',
      url: `${SITE}/calculator`,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web',
      isAccessibleForFree: true,
      description: 'Work out the selling price, profit margin, break-even units and revenue goal for your products.',
    },
    body: wrap(`
  <h1>Free price calculator for resellers and shop owners</h1>
  <p>Work out what price to sell at, whether a sale makes a profit, how many units you need to break even, and how much to sell to reach a revenue goal. No account needed.</p>
  <ul>
    <li><strong>Sell price</strong> — from your cost and the margin or profit you want, with optional tax</li>
    <li><strong>Profit check</strong> — profit, margin and return on investment for any price</li>
    <li><strong>Break-even</strong> — how many units to sell to cover your costs</li>
    <li><strong>Revenue goal</strong> — how many units to sell per day, week and month</li>
  </ul>
  <p><a href="/">ResellTrack</a> — record sales, manage stock by size or colour and see your real profit.</p>`),
  },
]

const headBlock = p => `<!--seo:start-->
    <title>${p.title}</title>
    <meta name="description" content="${esc(p.desc)}" />
    <link rel="canonical" href="${SITE}${p.path}" />
    <meta name="robots" content="index, follow, max-image-preview:large" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="ResellTrack" />
    <meta property="og:title" content="${esc(p.ogTitle)}" />
    <meta property="og:description" content="${esc(p.desc)}" />
    <meta property="og:url" content="${SITE}${p.path}" />
    <meta property="og:image" content="${IMG}" />
    <meta property="og:image:width" content="1254" />
    <meta property="og:image:height" content="1254" />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content="${esc(p.ogTitle)}" />
    <meta name="twitter:description" content="${esc(p.desc)}" />
    <meta name="twitter:image" content="${IMG}" />
    <script type="application/ld+json">${JSON.stringify(p.ld)}</script>
    <!--seo:end-->`

const template = readFileSync(`${DIST}/index.html`, 'utf8')
const need = (cond, msg) => { if (!cond) { console.error('seo-pages: ' + msg); process.exit(1) } }
need(template.includes('<!--seo:body-->'),  'marker <!--seo:body--> not found in dist/index.html')
need(template.includes('<!--seo:start-->') && template.includes('<!--seo:end-->'), 'head markers not found in dist/index.html')

for (const p of pages) {
  let html = template
  if (p.head !== null && p.title) {
    html = html.replace(/<!--seo:start-->[\s\S]*?<!--seo:end-->/, () => headBlock(p))
  }
  html = html.replace('<!--seo:body-->', () => p.body)
  need(!html.includes('<!--seo:body-->'), `body marker not replaced for ${p.path}`)
  if (p.path !== '/') mkdirSync(p.file.replace(/\/index\.html$/, ''), { recursive: true })
  writeFileSync(p.file, html)
  console.log(`seo-pages: wrote ${p.file}`)
}

for (const f of ['robots.txt', 'sitemap.xml']) {
  need(existsSync(`${DIST}/${f}`), `${f} is missing from dist (it should be copied from public/)`)
}
console.log('seo-pages: robots.txt and sitemap.xml present')
