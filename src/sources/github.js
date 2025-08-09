import fetch from 'node-fetch';

/**
 * Recupera los últimos lanzamientos de repositorios en GitHub.
 * @param {Object} config Debe tener repos (array de "owner/repo").
 * @param {number} max Máximo de items por repo
 */
export async function fetchSource(config, max = 5) {
  const repos = config.repos || [];
  const results = [];
  for (const repo of repos) {
    const url = `https://api.github.com/repos/${repo}/releases`;
    try {
      const res = await fetch(url, { timeout: 15000, headers: { 'User-Agent': 'discord-news-bot' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const releases = await res.json();
      releases.slice(0, max).forEach((rel) => {
        results.push({
          id: rel.id ? String(rel.id) : `${repo}-${rel.tag_name}`,
          title: `${repo} ${rel.name || rel.tag_name}`,
          summary: rel.body?.slice(0, 500) || '',
          link: rel.html_url,
          source: 'GitHub',
          date: rel.published_at,
          authors: [rel.author?.login || '']
        });
      });
    } catch (err) {
      console.warn(`Error al recuperar lanzamientos de ${repo}:`, err.message);
    }
  }
  return results;
}