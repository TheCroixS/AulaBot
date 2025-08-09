import { readFile } from 'fs/promises';
import YAML from 'yaml';

/**
 * Carga y parsea un archivo YAML desde el disco.
 * @param {string} path Ruta del archivo YAML.
 * @returns {Promise<Object>} Objeto con la configuración parseada.
 */
export async function loadYaml(path) {
  const raw = await readFile(path, 'utf8');
  return YAML.parse(raw);
}

/**
 * Carga la configuración completa del bot. Lee feeds.yml y taxonomy.yml.
 */
export async function loadConfig() {
  const feeds = await loadYaml(new URL('./feeds.yaml', import.meta.url));
  const taxonomy = await loadYaml(new URL('./taxonomy.yaml', import.meta.url));
  return { feeds, taxonomy };
}