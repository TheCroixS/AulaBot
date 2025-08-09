/**
 * Elimina acentos y diacríticos de un texto.
 * @param {string} str
 */
function stripDiacritics(str) {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC');
}

/**
 * Normaliza un texto a minúsculas y sin tildes.
 * @param {string} str
 */
function normalize(str) {
  if (!str) return '';
  return stripDiacritics(str).toLowerCase();
}

/**
 * Clasifica un item en categorías y devuelve un objeto con confidencias por categoría.
 * @param {Object} item Contiene title y summary
 * @param {Object} categories Taxonomía con keywords include/exclude
 */
export function classify(item, categories) {
  const text = normalize(item.title + ' ' + (item.summary || ''));
  const confidences = {};
  for (const [name, cfg] of Object.entries(categories)) {
    const inc = cfg.keywords?.include || [];
    const exc = cfg.keywords?.exclude || [];
    let hitsInc = 0;
    let hitsExc = 0;
    for (const kw of inc) {
      if (text.includes(normalize(kw))) hitsInc++;
    }
    for (const kw of exc) {
      if (text.includes(normalize(kw))) hitsExc++;
    }
    // puntuación base: hitsInc - 1.5 * hitsExc
    const score = hitsInc * 1.0 - hitsExc * 1.5;
    // base y factor definidas por heurística
    const base = 0.3;
    const factor = 0.1;
    let conf = base + score * factor;
    if (conf > 1) conf = 1;
    if (conf < 0) conf = 0;
    confidences[name] = conf;
  }
  return { confidences };
}