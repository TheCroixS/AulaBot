import fetch from 'node-fetch';

/**
 * Recupera obras de Crossref.
 * @param {Object} config Debe tener query
 * @param {number} max
 */
export async function fetchSource(config, max = 10) {
  const query = encodeURIComponent(config.query || '');
  const url = `https://api.crossref.org/works?query=${query}&rows=${max}&sort=published&order=desc`;
  const res = await fetch(url, { timeout: 15000 });
  const data = await res.json();
  const items = data?.message?.items || [];
  return items.map((it) => {
    const title = Array.isArray(it.title) ? it.title[0] : it.title;
    const summary = Array.isArray(it['container-title']) ? it['container-title'][0] : (it['container-title'] || '');
    const link = it.URL;
    const authors = (it.author || []).map((a) => `${a.given || ''} ${a.family || ''}`.trim());
    return {
      id: it.DOI || link,
      title: title || '',
      summary: summary || '',
      link,
      source: 'Crossref',
      date: it.published && it.published['date-parts'] && it.published['date-parts'][0] ? it.published['date-parts'][0].join('-') : null,
      authors
    };
  });
}