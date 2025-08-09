import cron from 'node-cron';
import pLimit from 'p-limit';
import { fetchSource } from './news.js';
import { classify } from './classify.js';
import { publishItem } from './publish.js';
import { seen, mark } from './store.js';

/**
 * Schedule periodic jobs to fetch news from sources defined in feedsConfig.
 * Each source is processed sequentially with a concurrency limit to avoid
 * overwhelming Discord and external APIs. The timezone can be set via the
 * environment variable TZ.
 *
 * @param {import('discord.js').Client} client The Discord client.
 * @param {string} guildId The guild ID where news will be published.
 * @param {Object} feedsConfig The feeds configuration loaded from YAML.
 * @param {Object} taxonomy The taxonomy configuration used for classification.
 */
export function scheduleJobs(client, guildId, feedsConfig, taxonomy) {
  const interval = feedsConfig.interval_minutes || 60;
  const spec = `*/${interval} * * * *`;
  console.log(`Programando cron cada ${interval} minutos`);
  cron.schedule(
    spec,
    async () => {
      console.log('Ejecutando extracción de fuentes...');
      await runAllOnce(client, guildId, feedsConfig, taxonomy);
      console.log('Extracción completada');
    },
    { timezone: process.env.TZ || 'America/Santiago' }
  );
}

/**
 * Run a single pass over all defined sources, fetching new items, classifying
 * them and publishing them to their respective channels. Duplicate items
 * (by id, link or title) are skipped.
 *
 * @param {import('discord.js').Client} client The Discord client.
 * @param {string} guildId The guild ID where news will be published.
 * @param {Object} feedsConfig The feeds configuration loaded from YAML.
 * @param {Object} taxonomy The taxonomy configuration used for classification.
 */
export async function runAllOnce(client, guildId, feedsConfig, taxonomy) {
  const limit = pLimit(2); // limit concurrent fetches to 2
  const tasks = feedsConfig.sources.map((source) =>
    limit(() => processSource(client, guildId, feedsConfig, taxonomy, source))
  );
  await Promise.all(tasks);
}

async function processSource(client, guildId, feedsConfig, taxonomy, source) {
  try {
    const items = await fetchSource(source, feedsConfig.max_items_per_source || 10);
    if (!items || items.length === 0) return;
    for (const item of items) {
      const id = item.id || item.link || item.title;
      if (!id) continue;
      if (seen(id)) continue; // skip if already processed
      const confidences = classify(item, taxonomy.categories);
      // Choose the best category by highest confidence; if none above 0, use fallback
      let bestCat = null;
      let bestScore = 0;
      for (const [cat, score] of Object.entries(confidences)) {
        if (score > bestScore) {
          bestScore = score;
          bestCat = cat;
        }
      }
      let channelName;
      let pingRoles = [];
      if (bestCat && taxonomy.categories[bestCat]) {
        channelName = taxonomy.categories[bestCat].channel;
        pingRoles = taxonomy.categories[bestCat].ping_roles || [];
      } else {
        channelName = taxonomy.routing?.fallback?.channel;
        pingRoles = taxonomy.routing?.fallback?.ping_roles || [];
      }
      // Publish item to the selected channel
      await publishItem(client, guildId, channelName, item, pingRoles);
      mark(id);
    }
  } catch (err) {
    console.error(`Error al procesar fuente ${source.name}:`, err);
  }
}