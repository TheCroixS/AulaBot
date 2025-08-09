import { EmbedBuilder } from 'discord.js';

/**
 * Envía un objeto item a un canal específico con ping a roles.
 * @param {Client} client
 * @param {string} guildId
 * @param {Object} route Contiene channel y confidence
 * @param {Object} item Contiene title, summary, link, source, date, authors
 * @param {string[]} pingRoles Roles a mencionar
 */
export async function publishItem(client, guildId, route, item, pingRoles = []) {
  const guild = await client.guilds.fetch(guildId);
  const channel = guild.channels.cache.find((c) => c.name === route.channel);
  if (!channel) {
    console.error(`No se encontró el canal ${route.channel} en el guild.`);
    return;
  }
  const embed = new EmbedBuilder()
    .setTitle(item.title?.slice(0, 255) || 'Actualización')
    .setURL(item.link || '')
    .setDescription((item.summary || '').slice(0, 1000))
    .addFields(
      { name: 'Fuente', value: item.source || '—', inline: true },
      { name: 'Fecha', value: item.date ? formatDate(item.date) : '—', inline: true },
      { name: 'Autores', value: (item.authors || []).join(', ').slice(0, 1024) || '—', inline: false },
      { name: 'Categoría', value: route.category, inline: true },
      { name: 'Confianza', value: (route.confidence != null ? route.confidence.toFixed(2) : '—'), inline: true }
    );
  const mention = pingRoles.length ? pingRoles.map((r) => `<@&${guild.roles.cache.find((role) => role.name === r)?.id}>`).join(' ') + '\n' : '';
  await channel.send({ content: mention, embeds: [embed] });
}

function formatDate(d) {
  // d may be iso string or date object
  try {
    const date = new Date(d);
    return date.toISOString().split('T')[0];
  } catch {
    return String(d);
  }
}