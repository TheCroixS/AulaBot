import fetch from 'node-fetch';
import { XMLParser } from 'fast-xml-parser';

const parser = new XMLParser({ ignoreAttributes: false });

/**
 * Recupera artículos de arXiv usando su API de Atom.
 * @param {Object} config Debe tener query
 * @param {number} max
 */
export async function fetchSource(config, max = 10) {
  const search = encodeURIComponent(config.query || '');
  const url = `http://export.arxiv.org/api/query?search_query=${search}&max_results=${max}&sortBy=submittedDate&sortOrder=descending`;
  const res = await fetch(url, { timeout: 15000 });
  const xml = await res.text();
  const feed = parser.parse(xml);
  const entries = feed?.feed?.entry || [];
  const list = Array.isArray(entries) ? entries : [entries];
  return list.map((e) => {
    const linkObj = Array.isArray(e.link) ? e.link.find((l) => l['@_type'] === 'text/html') : e.link;
    const link = linkObj?.['@_href'] || e.id;
    const authors = e.author ? (Array.isArray(e.author) ? e.author : [e.author]) : [];
    return {
      id: e.id,
      title: e.title?.trim() || '',
      summary: e.summary?.trim() || '',
      link,
      source: 'arXiv',
      date: e.published || null,
      authors: authors.map((a) => a.name).filter(Boolean)
    };
  });
}