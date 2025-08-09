import Parser from 'rss-parser';

const parser = new Parser();

/**
 * Recupera artículos de un feed RSS genérico.
 * @param {Object} config Contiene url y name
 * @param {number} max Máximo de items a devolver
 * @returns {Promise<Array>} Array de items estandarizados
 */
export async function fetchSource(config, max = 10) {
  if (!config.url) return [];
  const feed = await parser.parseURL(config.url);
  const items = feed.items || [];
  return items.slice(0, max).map((it) => {
    return {
      id: it.guid || it.link,
      title: it.title || '',
      summary: it.contentSnippet || it.content || it.summary || '',
      link: it.link || '',
      source: config.name || feed.title || 'RSS',
      date: it.isoDate || it.pubDate || null,
      authors: it.creator ? [it.creator] : []
    };
  });
}