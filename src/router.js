import { classify } from './classify.js';

/**
 * Determina en qué categorías/canales publicar un item en base a la taxonomía.
 * @param {Object} item
 * @param {Object} taxonomy
 * @returns {Array<{category: string, channel: string, confidence: number}>}
 */
export function routeItem(item, taxonomy) {
  const { confidences } = classify(item, taxonomy.categories);
  const arr = Object.entries(confidences).map(([name, conf]) => ({ name, conf }));
  arr.sort((a, b) => b.conf - a.conf);
  const rules = taxonomy.routing || {};
  const routes = [];
  for (const entry of arr) {
    if (routes.length >= (rules.max_categories_per_item || 1)) break;
    if (routes.length === 0) {
      if (entry.conf >= (rules.threshold_single ?? 0.6)) {
        routes.push({ category: entry.name, channel: taxonomy.categories[entry.name].channel, confidence: entry.conf });
      }
    } else {
      if (entry.conf >= (rules.threshold_multilabel ?? 0.75)) {
        routes.push({ category: entry.name, channel: taxonomy.categories[entry.name].channel, confidence: entry.conf });
      }
    }
  }
  if (routes.length === 0) {
    const fallback = rules.fallback || {};
    return [{ category: fallback.category || 'General', channel: fallback.channel || 'noticias-general', confidence: 0 }];
  }
  return routes;
}