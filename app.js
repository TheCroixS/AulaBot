import 'dotenv/config';
import { Client, GatewayIntentBits, REST, Routes, Partials } from 'discord.js';
import cron from 'node-cron';
import { loadConfig } from './config.js';
import { ensureGuildSetup, registerSlashCommands, handleInteractions } from './src/discord.js';
import { scheduleJobs } from './src/scheduler.js';

async function main() {
  const { feeds, taxonomy } = await loadConfig();
  const token = process.env.DISCORD_TOKEN;
  if (!token) {
    console.error('ERROR: DISCORD_TOKEN no definido en .env');
    process.exit(1);
  }
  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
    partials: [Partials.GuildMember]
  });
  client.once('ready', async () => {
    const guildId = process.env.GUILD_ID || client.guilds.cache.first()?.id;
    if (!guildId) {
      console.error('No se encontró GUILD_ID ni guilds en caché. Asegúrate de que el bot esté en al menos un servidor.');
      return;
    }
    const guild = await client.guilds.fetch(guildId);
    console.log(`Bot autenticado como ${client.user.tag} en guild ${guild.name}`);
    await ensureGuildSetup(guild, taxonomy);
    await registerSlashCommands(client.user.id, guildId);
    scheduleJobs(client, feeds, taxonomy);
  });
  client.on('interactionCreate', (interaction) => {
    handleInteractions(interaction, taxonomy);
  });
  client.login(token).catch((err) => {
    console.error('Error al iniciar sesión con el token:', err);
  });
}
main().catch((err) => {
  console.error(err);
});