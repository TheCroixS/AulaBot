import Parser from 'rss-parser';
import fetch from 'node-fetch';
import { XMLParser } from 'fast-xml-parser';

const rssParser = new Parser();

/**
 * Fetch items from a single source definition. Supports multiple types:
 * - rss: fetches from an RSS/Atom feed URL
 * - arxiv: queries the arXiv API and parses Atom XML
 * - crossref, pubmed, semantic, github: not yet implemented
 *
 * Each returned item should have at least id/link/title and summary.
 *
 * @param {Object} source Source definition from feeds.yaml.
 * @param {number} limit Maximum number of items to return.
 * @returns {Promise<Array<Object>>}
 */
export async function fetchSource(source, limit = 10) {
  switch (source.type) {
    case 'rss':
      return await fetchRss(source.url, limit);
    case 'arxiv':
      return await fetchArxiv(source.query, limit);
    default:
      console.warn(`Tipo de fuente no implementado: ${source.type}`);
      return [];
  }
}

async function fetchRss(url, limit) {
  try {
    const feed = await rssParser.parseURL(url);
    const items = (feed.items || []).slice(0, limit).map((it) => {
      return {
        id: it.guid || it.id || it.link || it.title,
        title: it.title || '',
        summary: it.contentSnippet || it.content || it.summary || '',
        link: it.link || '',
        source: feed.title || url,
        date: it.isoDate || it.pubDate || null,
        authors: it.creator ? [it.creator] : []
      };
    });
    return items;
  } catch (err) {
    console.error('Error leyendo RSS', url, err);
    return [];
  }
}

async function fetchArxiv(query, limit) {
  try {
    const apiUrl = `http://export.arxiv.org/api/query?search_query=${encodeURIComponent(
      query
    )}&max_results=${limit}&sortBy=submittedDate&sortOrder=descending`;
    const res = await fetch(apiUrl, { timeout: 15000 });
    const xml = await res.text();
    const parser = new XMLParser({ ignoreAttributes: false });
    const feed = parser.parse(xml);
    const entries = feed.feed?.entry || [];
    // Ensure entries is an array
    const arr = Array.isArray(entries) ? entries : [entries];
    return arr.map((e) => {
      const authors = Array.isArray(e.author)
        ? e.author.map((a) => a.name)
        : [e.author?.name].filter(Boolean);
      const linkEntry = Array.isArray(e.link)
        ? e.link.find((l) => l['@_type'] === 'text/html')?.['@_href']
        : e.link?.['@_href'];
      return {
        id: e.id,
        title: e.title?.trim() || '',
        summary: e.summary?.trim() || '',
        link: linkEntry || e.id,
        source: 'arXiv',
        date: e.published || null,
        authors
      };
    });
  } catch (err) {
    console.error('Error consultando arXiv', err);
    return [];
  }
}