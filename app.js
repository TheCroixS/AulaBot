import { Client, GatewayIntentBits, Partials } from 'discord.js';
import dotenv from 'dotenv';
import { loadConfig } from './config.js';
import {
  ensureGuildSetup,
  registerSlashCommands,
  handleInteractions
} from './src/discord.js';
import { scheduleJobs, runAllOnce } from './src/scheduler.js';

// Load environment variables from .env if present. On Replit you should set
// these variables in the Secrets panel instead of storing them in code.
dotenv.config();

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('DISCORD_TOKEN is not defined. Please set it in your Secrets.');
  process.exit(1);
}

// Initialize Discord client with required intents. We need Guilds to
// operate slash commands, GuildMembers to manage roles, and GuildMessages
// to interact with channels. No message content intent is needed as we
// don't read user messages.
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages
  ],
  partials: [Partials.GuildMember]
});

client.once('ready', async () => {
  try {
    // Load static configuration from YAML files
    const { feeds, taxonomy } = await loadConfig();
    // Determine the guild ID. If provided via env use it, otherwise
    // default to the first guild the bot is a member of. If the bot is
    // not in any guild this will throw.
    let guild;
    const guildId = process.env.GUILD_ID;
    if (guildId) {
      guild = await client.guilds.fetch(guildId);
    } else {
      guild = client.guilds.cache.first();
    }
    if (!guild) {
      console.error('The bot is not a member of any guild.');
      return;
    }
    console.log(`Bot autenticado como ${client.user.tag} en guild ${guild.name}`);
    // Ensure base roles and news channels exist according to the taxonomy
    await ensureGuildSetup(guild, taxonomy);
    // Register slash commands for this guild
    await registerSlashCommands(client.application.id, guild.id);
    // Perform an initial pull of all sources and publish any new items
    await runAllOnce(client, guild.id, feeds, taxonomy);
    // Schedule cron jobs to periodically pull sources
    scheduleJobs(client, guild.id, feeds, taxonomy);
  } catch (err) {
    console.error('Error during bot initialization:', err);
  }
});

// Assign a default role to new members and send them a welcome message
// When someone joins the guild, we automatically assign them the "Invitado"
// role so they can only see the rules and support channels. A direct
// message is also sent with instructions on how to accept the rules and
// subscribe to topics. This handler requires the GuildMembers intent.
client.on('guildMemberAdd', async (member) => {
  try {
    const guild = member.guild;
    // Find or create the Invitado role
    let guestRole = guild.roles.cache.find((r) => r.name === 'Invitado');
    if (!guestRole) {
      guestRole = await guild.roles.create({ name: 'Invitado', permissions: [] });
    }
    await member.roles.add(guestRole);
    // Send a DM with instructions. We wrap this in try/catch because users
    // may have DMs disabled. The message explains how to view the rules
    // channel, accept the rules, and subscribe to topics.
    try {
      const reglasChannel = guild.channels.cache.find((c) => c.name === 'reglas');
      await member.send(
        `¡Bienvenido a **${guild.name}**!\n\n` +
        `Primero, por favor lee el canal de reglas (${reglasChannel ? `#${reglasChannel.name}` : 'reglas'}) y pulsa el botón **Acepto** para obtener acceso completo.\n` +
        `Luego podrás suscribirte a los temas que más te interesen con el comando \/suscribir. ¡Que disfrutes tu estancia!`
      );
    } catch (dmErr) {
      // Ignore DM errors silently
    }
  } catch (err) {
    console.error('Error asignando rol Invitado:', err);
  }
});

// Listen for interactions (slash commands and buttons)
client.on('interactionCreate', async (interaction) => {
  try {
    const { taxonomy } = await loadConfig();
    await handleInteractions(interaction, taxonomy);
  } catch (err) {
    console.error('Error handling interaction:', err);
  }
});

client.login(token);