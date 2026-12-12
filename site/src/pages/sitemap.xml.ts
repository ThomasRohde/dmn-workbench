// The sitemap for search engines, at /dmn-workbench/sitemap.xml (it is submitted in Google Search Console).
// It lists each page of src/data/site.ts, so that a new page is in it when it is in that list.
import type { APIRoute } from 'astro';
import { href, pages } from '../data/site';

export const GET: APIRoute = ({ site }) => {
  const urls = pages.map((p) => `  <url>\n    <loc>${new URL(href(p.path), site).href}</loc>\n  </url>`).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
