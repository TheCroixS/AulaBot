// Simple in-memory store to track IDs of processed items. In a persistent
// environment this could be replaced with a database or file-based store.

const seenIds = new Set();

/**
 * Check whether an item has been processed before.
 *
 * @param {string} id Unique identifier for the news item.
 * @returns {boolean} True if the item has been seen.
 */
export function seen(id) {
  return seenIds.has(id);
}

/**
 * Mark an item as processed.
 *
 * @param {string} id Unique identifier for the news item.
 */
export function mark(id) {
  seenIds.add(id);
}