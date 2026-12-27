// Article JSON-LD dateModified is the editorial source of truth. This command
// copies that recorded date; it never substitutes the build or current date.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const sitemapPath = path.join(root, 'sitemap.xml');
let sitemap = fs.readFileSync(sitemapPath, 'utf8');
const format = date => new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
}).format(new Date(date + 'T00:00:00Z'));
let changed = 0;
for (const match of sitemap.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>\s*<\/url>/g)) {
  const file = path.join(root, new URL(match[1]).pathname, 'index.html');
  const original = fs.readFileSync(file, 'utf8');
  const articles = [...original.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map(item => JSON.parse(item[1])).filter(item => ['Article', 'BlogPosting'].includes(item['@type']));
  if (!articles.length) continue;
  const article = articles[0];
  const date = article.dateModified;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) !== date) {
    throw new Error(file + ': a valid editorial dateModified is required');
  }
  let html = original;
  if (!original.includes('<html lang="ar"')) {
    html = html.replace(/(<div class="meta">)([\s\S]*?)(<\/div>)/, (all, open, content, close) => {
      const updated = '<span>Updated ' + format(date) + '</span>';
      if (/<span>Updated [^<]+<\/span>/.test(content)) {
        return open + content.replace(/<span>Updated [^<]+<\/span>/, updated) + close;
      }
      // Publication and revision on the same day do not need a duplicate label.
      if (date === article.datePublished) return all;
      return open + content.replace(/(<span>Published[^<]*<\/span>)/, '$1 · ' + updated) + close;
    });
  }
  if (html !== original) { fs.writeFileSync(file, html); changed++; }
  sitemap = sitemap.replace(match[0], match[0].replace('<lastmod>' + match[2] + '</lastmod>', '<lastmod>' + date + '</lastmod>'));
}
fs.writeFileSync(sitemapPath, sitemap);
console.log(`Synchronized recorded article dates in ${changed} HTML pages and sitemap.xml.`);
