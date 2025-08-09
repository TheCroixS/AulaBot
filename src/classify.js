/**
 * Classify a news item against the taxonomy categories. It computes a simple
 * confidence score for each category based on keyword occurrences in the
 * item's title and summary. The confidence is the number of matched
 * keywords divided by the total number of keywords for the category.
 *
 * @param {Object} item News item with title and summary.
 * @param {Object} categories Taxonomy categories with keywords arrays.
 * @returns {Object} Mapping of category name to confidence score.
 */
export function classify(item, categories) {
  const text = `${item.title || ''} ${item.summary || ''}`.toLowerCase();
  const confidences = {};
  for (const [cat, cfg] of Object.entries(categories)) {
    const kwds = cfg.keywords || [];
    if (kwds.length === 0) {
      confidences[cat] = 0;
      continue;
    }
    let hits = 0;
    for (const kw of kwds) {
      const kwLower = kw.toLowerCase();
      if (text.includes(kwLower)) hits += 1;
    }
    confidences[cat] = hits / kwds.length;
  }
  return confidences;
}