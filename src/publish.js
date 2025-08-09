import { EmbedBuilder } from 'discord.js';

/**
 * Publish a news item to a specific channel within a guild. The function
 * constructs a rich embed and optionally pings roles associated with the
 * category.
 *
 * @param {import('discord.js').Client} client Discord client
 * @param {string} guildId ID of the guild
 * @param {string} channelName Name of the channel to post in
 * @param {Object} item The news item to publish
 * @param {Array<string>} pingRoles List of role names to mention
 */
export async function publishItem(client, guildId, channelName, item, pingRoles = []) {
  try {
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return;
    const channel = guild.channels.cache.find(
      (c) => c.name === channelName && c.type === 0
    );
    if (!channel) {
      console.warn(`Channel ${channelName} no encontrado en guild ${guild.name}`);
      return;
    }
    // Resolve role mentions
    const mentions = [];
    for (const roleName of pingRoles) {
      const role = guild.roles.cache.find((r) => r.name === roleName);
      if (role) {
        mentions.push(`<@&${role.id}>`);
      }
    }
    const mentionText = mentions.length > 0 ? mentions.join(' ') + '\n' : '';
    const embed = new EmbedBuilder()
      .setTitle(item.title?.substring(0, 256) || 'Sin título')
      .setURL(item.link || '')
      .setDescription((item.summary || '').substring(0, 900) || '…')
      .addFields(
        { name: 'Fuente', value: item.source || '—', inline: true },
        { name: 'Fecha', value: item.date ? new Date(item.date).toISOString().split('T')[0] : '—', inline: true },
        { name: 'Autores', value: (item.authors || []).join(', ').substring(0, 1024) || '—', inline: true }
      );
    await channel.send({ content: mentionText, embeds: [embed] });
  } catch (err) {
    console.error('Error publicando noticia:', err);
  }
}