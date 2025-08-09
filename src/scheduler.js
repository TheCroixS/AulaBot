import cron from 'node-cron';
import pLimit from 'p-limit';
import { routeItem } from './router.js';
import { publishItem } from './publish.js';
import { seen, mark } from './store.js';

// Dynamically import source modules on demand
const sourceLoaders = {
  rss: () => import('./sources/rss.js'),
  arxiv: () => import('./sources/arxiv.js'),
  crossref: () => import('./sources/crossref.js'),
  pubmed: () => import('./sources/pubmed.js'),
  semantic: () => import('./sources/semantic.js'),
  github: () => import('./sources/github.js')
};

/**
 * Programa tareas periódicas para recuperar fuentes y publicar en canales.
 * @param {Client} client
 * @param {Object} feedsConfig
 * @param {Object} taxonomy
 */
export function scheduleJobs(client, feedsConfig, taxonomy) {
  const interval = feedsConfig.interval_minutes || 60;
  const spec = `*/${interval} * * * *`;
  console.log(`Programando cron cada ${interval} minutos`);
  cron.schedule(spec, async () => {
    console.log('Ejecutando extracción de fuentes...');
    const limit = pLimit(3);
    const jobs = feedsConfig.sources.map((source) => limit(() => processSource(client, feedsConfig, taxonomy, source)));
    await Promise.all(jobs);
    console.log('Extracción completada');
  }, { timezone: process.env.TZ || 'America/Santiago' });
}

async function processSource(client, feedsConfig, taxonomy, source) {
  try {
    const loader = sourceLoaders[source.type];
    if (!loader) {
      console.warn(`Tipo de fuente no soportado: ${source.type}`);
      return;
    }
    const module = await loader();
    const fetchFn = module.fetchSource || module.default || module[source.type] || module.fetchRss;
    const items = await fetchFn(source, feedsConfig.max_items_per_source || 10);
    for (const item of items) {
      const id = item.id || item.link || item.title;
      if (seen(id)) continue;
      const routes = routeItem(item, taxonomy);
      for (const route of routes) {
        const catCfg = taxonomy.categories[route.category] || {};
        const pingRoles = catCfg.ping_roles || [];
        await publishItem(client, client.guilds.cache.first()?.id, route, item, pingRoles);
      }
      mark(id, item);
    }
  } catch (err) {
    console.error(`Error al procesar fuente ${source.name}:`, err);
  }
}