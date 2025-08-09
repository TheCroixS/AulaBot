import fs from 'fs/promises';
import YAML from 'yaml';

/**
 * Load a YAML file from a given path. If the file does not exist this
 * function will throw. Use try/catch around calls if the file is optional.
 *
 * @param {string|URL} filePath Path or file URL to YAML file.
 * @returns {Promise<any>} Parsed YAML as a JavaScript object.
 */
export async function loadYaml(filePath) {
  const data = await fs.readFile(filePath, 'utf8');
  return YAML.parse(data);
}

/**
 * Load the primary configuration files for the bot. This includes the
 * news feed definitions and the taxonomy used for routing news items.
 * If the optional malla YAML is present, it will be returned as well.
 *
 * @returns {Promise<{feeds: any, taxonomy: any, malla: any | null}>}
 */
export async function loadConfig() {
  const feeds = await loadYaml(new URL('./feeds.yaml', import.meta.url));
  const taxonomy = await loadYaml(new URL('./taxonomy.yaml', import.meta.url));
  let malla = null;
  try {
    malla = await loadYaml(new URL('./malla_icom.yaml', import.meta.url));
  } catch (err) {
    // malla is optional; ignore errors
  }
  return { feeds, taxonomy, malla };
}