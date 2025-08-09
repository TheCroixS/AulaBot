import { REST, Routes, SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionsBitField
} from 'discord.js';
import { loadYaml } from '../config.js';
import { scheduleJobs, runAllOnce } from './scheduler.js';

/**
 * Ensure that the guild has all of the base roles and news channels defined in
 * the taxonomy. Creates missing roles and channels as needed.
 *
 * @param {import('discord.js').Guild} guild The guild to configure.
 * @param {Object} taxonomy The taxonomy configuration loaded from YAML.
 */
export async function ensureGuildSetup(guild, taxonomy) {
  // Base roles used for general purpose. These are created without any
  // permissions so that they don't grant additional rights by default.
  const baseRoles = ['Administrador', 'Investigador', 'Estudiante', 'Invitado'];
  for (const roleName of baseRoles) {
    let role = guild.roles.cache.find((r) => r.name === roleName);
    if (!role) {
      role = await guild.roles.create({ name: roleName, permissions: [] });
      console.log(`Rol creado: ${roleName}`);
    }
  }
  // Create ping roles for each category. These roles allow users to opt in to
  // notifications for specific types of news.
  for (const catName of Object.keys(taxonomy.categories || {})) {
    const { ping_roles } = taxonomy.categories[catName];
    for (const roleName of ping_roles || []) {
      let role = guild.roles.cache.find((r) => r.name === roleName);
      if (!role) {
        await guild.roles.create({ name: roleName, permissions: [] });
        console.log(`Rol creado: ${roleName}`);
      }
    }
  }
  // Create a text channel for each category where news will be posted.
  for (const catName of Object.keys(taxonomy.categories || {})) {
    const { channel } = taxonomy.categories[catName];
    let chan = guild.channels.cache.find(
      (c) => c.name === channel && c.type === 0
    );
    if (!chan) {
      chan = await guild.channels.create({ name: channel, type: 0 });
      console.log(`Canal creado: ${channel}`);
    }
  }
  // Create the fallback channel if defined in the routing config
  const fallback = taxonomy.routing?.fallback;
  if (fallback) {
    const { channel: fbChannel } = fallback;
    let chan = guild.channels.cache.find(
      (c) => c.name === fbChannel && c.type === 0
    );
    if (!chan) {
      await guild.channels.create({ name: fbChannel, type: 0 });
      console.log(`Canal creado: ${fbChannel}`);
    }
  }
}

/**
 * Register slash commands for the bot. These commands are scoped to the
 * specific guild to allow immediate availability without a global delay.
 *
 * @param {string} appId The application (bot) ID.
 * @param {string} guildId The guild ID where commands will be registered.
 */
export async function registerSlashCommands(appId, guildId) {
  const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
  const commands = [];
  // Command: setup-servidor
  commands.push(
    new SlashCommandBuilder()
      .setName('setup-servidor')
      .setDescription('Crea la estructura básica del servidor y las reglas.')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
      .toJSON()
  );
  // Command: setup-carrera
  commands.push(
    new SlashCommandBuilder()
      .setName('setup-carrera')
      .setDescription('Crea categorías y canales de una carrera desde YAML.')
      .addStringOption((opt) =>
        opt
          .setName('archivo')
          .setDescription('Nombre del archivo YAML de la malla.')
          .setRequired(true)
      )
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
      .toJSON()
  );
  // Command: suscribir
  commands.push(
    new SlashCommandBuilder()
      .setName('suscribir')
      .setDescription('Suscríbete a un tema de noticias.')
      .addStringOption((opt) =>
        opt
          .setName('tema')
          .setDescription('Nombre del rol de suscripción.')
          .setRequired(true)
      )
      .toJSON()
  );
  // Command: desuscribir
  commands.push(
    new SlashCommandBuilder()
      .setName('desuscribir')
      .setDescription('Cancela tu suscripción a un tema.')
      .addStringOption((opt) =>
        opt
          .setName('tema')
          .setDescription('Nombre del rol que deseas quitar.')
          .setRequired(true)
      )
      .toJSON()
  );
  // Command: forzar-actualizacion
  commands.push(
    new SlashCommandBuilder()
      .setName('forzar-actualizacion')
      .setDescription('Ejecuta una actualización manual de las fuentes.')
      .addStringOption((opt) =>
        opt
          .setName('fuente')
          .setDescription('Nombre de la fuente o "todas" para todas las fuentes.')
          .setRequired(false)
      )
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
      .toJSON()
  );
  // Command: estado
  commands.push(
    new SlashCommandBuilder()
      .setName('estado')
      .setDescription('Muestra un breve estado del bot.')
      .toJSON()
  );
  // Register commands in guild
  try {
    await rest.put(Routes.applicationGuildCommands(appId, guildId), {
      body: commands
    });
    console.log('Comandos slash registrados');
  } catch (err) {
    console.error('Error registrando comandos:', err);
  }
}

/**
 * Handle all interactions from users: slash commands and button presses.
 *
 * @param {import('discord.js').Interaction} interaction The interaction object.
 * @param {Object} taxonomy The taxonomy configuration.
 */
export async function handleInteractions(interaction, taxonomy) {
  // Button interactions are handled first
  if (interaction.isButton()) {
    if (interaction.customId === 'accept_rules') {
      try {
        const guild = interaction.guild;
        const member = interaction.member;
        // Create or fetch the Miembro role
        let memberRole = guild.roles.cache.find((r) => r.name === 'Miembro');
        if (!memberRole) {
          memberRole = await guild.roles.create({ name: 'Miembro', permissions: [] });
        }
        // Assign the role
        await member.roles.add(memberRole);
        await interaction.reply({
          content: '¡Gracias por aceptar las reglas! Ahora tienes acceso al servidor.',
          ephemeral: true
        });
      } catch (err) {
        console.error('Error asignando rol Miembro:', err);
        await interaction.reply({
          content: 'Hubo un error al asignar el rol. Por favor, contacta a un administrador.',
          ephemeral: true
        });
      }
    }
    return;
  }
  if (!interaction.isChatInputCommand()) return;
  const { commandName } = interaction;
  const guild = interaction.guild;
  const member = interaction.member;
  // suscribir / desuscribir
  if (commandName === 'suscribir' || commandName === 'desuscribir') {
    const tema = interaction.options.getString('tema');
    const role = guild.roles.cache.find(
      (r) => r.name.toLowerCase() === tema.toLowerCase()
    );
    if (!role) {
      await interaction.reply({
        content: `No se encontró el rol **${tema}**.`,
        ephemeral: true
      });
      return;
    }
    try {
      if (commandName === 'suscribir') {
        await member.roles.add(role);
        await interaction.reply({
          content: `Te has suscrito a **${role.name}**.`,
          ephemeral: true
        });
      } else {
        await member.roles.remove(role);
        await interaction.reply({
          content: `Has cancelado la suscripción a **${role.name}**.`,
          ephemeral: true
        });
      }
    } catch (err) {
      console.error('Error asignando/removiendo rol:', err);
      await interaction.reply({
        content: 'Error al modificar el rol. Intenta nuevamente o contacta al administrador.',
        ephemeral: true
      });
    }
    return;
  }
  // estado
  if (commandName === 'estado') {
    await interaction.reply({ content: 'AulaBot está activo y en funcionamiento.', ephemeral: true });
    return;
  }
  // forzar-actualizacion
  if (commandName === 'forzar-actualizacion') {
    await interaction.deferReply({ ephemeral: true });
    try {
      // Reload config to reflect any changes in files
      const { feeds } = await import('../config.js').then((m) => m.loadConfig());
      // runAllOnce expects feedsConfig (feeds) and taxonomy
      await runAllOnce(interaction.client, guild.id, feeds.feeds || feeds, taxonomy);
      await interaction.editReply({ content: 'Actualización forzada ejecutada.' });
    } catch (err) {
      console.error('Error durante actualización forzada:', err);
      await interaction.editReply({ content: `Error durante la actualización: ${err.message}` });
    }
    return;
  }
  // setup-servidor
  if (commandName === 'setup-servidor') {
    await interaction.deferReply({ ephemeral: true });
    try {
      await setupServer(guild);
      await interaction.editReply({ content: 'Estructura de servidor creada y reglas publicadas.' });
    } catch (err) {
      console.error('Error durante setup-servidor:', err);
      await interaction.editReply({ content: `Error durante setup-servidor: ${err.message}` });
    }
    return;
  }
  // setup-carrera
  if (commandName === 'setup-carrera') {
    const raw = interaction.options.getString('archivo');
    await interaction.deferReply({ ephemeral: true });
    try {
      // Clean input: remove any prefix like "archivo:" and trim
      const fileName = (raw || 'malla_icom.yaml').replace(/^.*:/, '').trim();
      await setupCarrera(guild, fileName);
      await interaction.editReply({ content: `Carrera configurada según ${fileName}.` });
    } catch (err) {
      console.error('Error durante setup-carrera:', err);
      await interaction.editReply({ content: `Error durante setup-carrera: ${err.message}` });
    }
    return;
  }
}

/**
 * Set up the base community structure. Creates a "comunidad" category with
 * channels for rules, welcome, announcements and support/tickets. Publishes
 * the rules embed with an acceptance button.
 *
 * @param {import('discord.js').Guild} guild The guild to configure.
 */
export async function setupServer(guild) {
  // Create roles Miembro and Invitado if they don't exist
  let memberRole = guild.roles.cache.find((r) => r.name === 'Miembro');
  if (!memberRole) {
    memberRole = await guild.roles.create({ name: 'Miembro', permissions: [] });
  }
  let guestRole = guild.roles.cache.find((r) => r.name === 'Invitado');
  if (!guestRole) {
    guestRole = await guild.roles.create({ name: 'Invitado', permissions: [] });
  }
  // Create community category
  const catName = '🛡️ comunidad';
  let communityCat = guild.channels.cache.find(
    (c) => c.name === catName && c.type === 4
  );
  if (!communityCat) {
    communityCat = await guild.channels.create({ name: catName, type: 4 });
  }
  // Define channels to create
  const channels = [
    { name: 'reglas', topic: 'Reglamento y código de conducta', readOnly: true },
    { name: 'bienvenida', topic: 'Bienvenida a los nuevos miembros', readOnly: true },
    { name: 'anuncios', topic: 'Anuncios generales del servidor', readOnly: true },
    { name: 'ayuda-y-tickets', topic: 'Soporte y creación de tickets', readOnly: false }
  ];
  const createdChannels = {};
  for (const info of channels) {
    let ch = guild.channels.cache.find(
      (c) => c.name === info.name && c.parentId === communityCat.id
    );
    if (!ch) {
      ch = await guild.channels.create({
        name: info.name,
        type: 0,
        topic: info.topic,
        parent: communityCat.id
      });
    }
    createdChannels[info.name] = ch;
    // Set permission overwrites: everyone role sees only reglas and tickets; Miembro sees all; Invitado only reglas and tickets
    const overwrites = [];
    if (info.name === 'reglas' || info.name === 'ayuda-y-tickets') {
      // Everyone can view
      overwrites.push({ id: guild.roles.everyone.id, allow: [PermissionsBitField.Flags.ViewChannel] });
    } else {
      // Hide from @everyone
      overwrites.push({ id: guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] });
    }
    // Invitado can only see reglas and tickets
    if (info.name === 'reglas' || info.name === 'ayuda-y-tickets') {
      overwrites.push({ id: guestRole.id, allow: [PermissionsBitField.Flags.ViewChannel] });
    } else {
      overwrites.push({ id: guestRole.id, deny: [PermissionsBitField.Flags.ViewChannel] });
    }
    // Miembro role can view all
    overwrites.push({ id: memberRole.id, allow: [PermissionsBitField.Flags.ViewChannel] });
    // Administrador always can view
    const adminRole = guild.roles.cache.find((r) => r.name === 'Administrador');
    if (adminRole) {
      overwrites.push({ id: adminRole.id, allow: [PermissionsBitField.Flags.ViewChannel] });
    }
    await ch.permissionOverwrites.set(overwrites);
  }
  // Publish rules embed in #reglas
  const reglasChannel = createdChannels['reglas'];
  // Remove previous bot messages to avoid duplicates
  const botMessages = (await reglasChannel.messages.fetch({ limit: 50 })).filter(
    (m) => m.author.id === guild.client.user.id
  );
  for (const msg of botMessages.values()) {
    await msg.delete().catch(() => {});
  }
  const embed = new EmbedBuilder()
    .setTitle('Reglamento y Código de Conducta')
    .setDescription(
      '**Respeto y conducta:** No se tolerarán insultos, discriminación o acoso.\n' +
        '**Propiedad intelectual:** El material compartido es sólo para uso interno, no distribuir fuera del servidor.\n' +
        '**Integridad académica:** Prohibido plagio y trampas.\n' +
        '**Privacidad:** No publiques datos personales de otros sin consentimiento.\n' +
        '**Uso de canales:** Usa cada canal para su propósito; revisa la descripción.\n' +
        '**Moderación:** Los moderadores pueden advertir o expulsar según la gravedad.\n\n' +
        'Pulsa **Acepto** para confirmar que has leído y aceptado estas reglas.'
    )
    .setColor(0x228b22)
    .setFooter({ text: 'Versión 1.0' });
  const button = new ButtonBuilder()
    .setCustomId('accept_rules')
    .setLabel('Acepto')
    .setStyle(ButtonStyle.Success);
  const row = new ActionRowBuilder().addComponents(button);
  await reglasChannel.send({ embeds: [embed], components: [row] });
}

/**
 * Configure a career (e.g. Ingeniería Comercial) by reading a YAML file. It
 * creates categories for each year and channels for each course within the
 * corresponding year category. No nested categories are created.
 *
 * @param {import('discord.js').Guild} guild The guild to configure.
 * @param {string} fileName The YAML filename located alongside config files.
 */
export async function setupCarrera(guild, fileName) {
  // Load the YAML describing the career plan
  const data = await loadYaml(new URL(`../${fileName}`, import.meta.url));
  if (!data || !data.carrera || !data.plan) {
    throw new Error('El archivo de malla es inválido o incompleto.');
  }
  const careerName = data.carrera.nombre;
  const careerCode = data.carrera.codigo;
  // Create a parent category for the career (informative only)
  const parentName = `${careerName} (${careerCode})`;
  let careerCat = guild.channels.cache.find(
    (c) => c.name === parentName && c.type === 4
  );
  if (!careerCat) {
    careerCat = await guild.channels.create({ name: parentName, type: 4 });
  }
  // Create categories per year. Categories cannot be nested in Discord, so
  // these will be top-level categories separate from the career category.
  for (const [year, courses] of Object.entries(data.plan)) {
    const yearName = `${careerCode} — ${year}`;
    let yearCat = guild.channels.cache.find(
      (c) => c.name === yearName && c.type === 4
    );
    if (!yearCat) {
      yearCat = await guild.channels.create({ name: yearName, type: 4 });
    }
    for (const course of courses) {
      const sigla = course.sigla;
      const nombre = course.nombre;
      await createCourse(guild, sigla, nombre, yearCat, careerCode);
    }
  }
}

/**
 * Create the roles and channels for a specific course within a year category.
 * Channels are created within the given category (year). Each course will
 * have several text channels: anuncios, clases, dudas, recursos y entregas.
 *
 * @param {import('discord.js').Guild} guild The guild where roles/channels are created.
 * @param {string} sigla The course code (e.g. ECO101).
 * @param {string} nombre The course name.
 * @param {import('discord.js').CategoryChannel} parentCat The parent category (year).
 * @param {string} careerCode The career code (unused but kept for future extensions).
 */
async function createCourse(guild, sigla, nombre, parentCat, careerCode) {
  const roles = await ensureScopedRoles(guild, sigla);
  const channels = [
    { name: `anuncios-${sigla.toLowerCase()}`, topic: `Anuncios de ${sigla}` },
    { name: `clases-${sigla.toLowerCase()}`, topic: `Material y clases de ${sigla}` },
    { name: `dudas-${sigla.toLowerCase()}`, topic: `Dudas y consultas de ${sigla}` },
    { name: `recursos-${sigla.toLowerCase()}`, topic: `Recursos y enlaces de ${sigla}` },
    { name: `entregas-${sigla.toLowerCase()}`, topic: `Tareas y entregas de ${sigla}` }
  ];
  for (const def of channels) {
    let ch = guild.channels.cache.find(
      (c) => c.name === def.name && c.parentId === parentCat.id
    );
    if (!ch) {
      ch = await guild.channels.create({
        name: def.name,
        type: 0,
        topic: def.topic,
        parent: parentCat.id
      });
    }
    // Permission overwrites for each channel. Deny everyone by default.
    const overwrites = [];
    overwrites.push({ id: guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] });
    // Professors: full access to manage messages and threads
    overwrites.push({ id: roles.prof.id, allow: [
      PermissionsBitField.Flags.ViewChannel,
      PermissionsBitField.Flags.SendMessages,
      PermissionsBitField.Flags.ManageMessages,
      PermissionsBitField.Flags.CreatePublicThreads,
      PermissionsBitField.Flags.CreatePrivateThreads,
      PermissionsBitField.Flags.SendMessagesInThreads,
      PermissionsBitField.Flags.ManageThreads,
      PermissionsBitField.Flags.EmbedLinks,
      PermissionsBitField.Flags.AttachFiles,
      PermissionsBitField.Flags.ReadMessageHistory,
      PermissionsBitField.Flags.AddReactions
    ] });
    // Assistants: can send messages and threads but cannot manage messages
    overwrites.push({ id: roles.ayu.id, allow: [
      PermissionsBitField.Flags.ViewChannel,
      PermissionsBitField.Flags.SendMessages,
      PermissionsBitField.Flags.CreatePublicThreads,
      PermissionsBitField.Flags.CreatePrivateThreads,
      PermissionsBitField.Flags.SendMessagesInThreads,
      PermissionsBitField.Flags.ReadMessageHistory,
      PermissionsBitField.Flags.EmbedLinks,
      PermissionsBitField.Flags.AttachFiles,
      PermissionsBitField.Flags.AddReactions
    ] });
    // Students: basic access
    overwrites.push({ id: roles.alu.id, allow: [
      PermissionsBitField.Flags.ViewChannel,
      PermissionsBitField.Flags.SendMessages,
      PermissionsBitField.Flags.CreatePublicThreads,
      PermissionsBitField.Flags.SendMessagesInThreads,
      PermissionsBitField.Flags.ReadMessageHistory,
      PermissionsBitField.Flags.AddReactions
    ] });
    // Administrators always can view
    const adminRole = guild.roles.cache.find((r) => r.name === 'Administrador');
    if (adminRole) {
      overwrites.push({ id: adminRole.id, allow: [PermissionsBitField.Flags.ViewChannel] });
    }
    await ch.permissionOverwrites.set(overwrites);
  }
}

/**
 * Create or fetch scoped roles for a given course. Scoped roles are named
 * "Profesor | Curso:SIGLA", "Ayudante | Curso:SIGLA" and "Alumno | Curso:SIGLA".
 *
 * @param {import('discord.js').Guild} guild The guild.
 * @param {string} sigla Course code.
 * @returns {Promise<{prof: any, ayu: any, alu: any}>}
 */
async function ensureScopedRoles(guild, sigla) {
  const profName = `Profesor | Curso:${sigla}`;
  const ayuName = `Ayudante | Curso:${sigla}`;
  const aluName = `Alumno | Curso:${sigla}`;
  let prof = guild.roles.cache.find((r) => r.name === profName);
  if (!prof) prof = await guild.roles.create({ name: profName, permissions: [] });
  let ayu = guild.roles.cache.find((r) => r.name === ayuName);
  if (!ayu) ayu = await guild.roles.create({ name: ayuName, permissions: [] });
  let alu = guild.roles.cache.find((r) => r.name === aluName);
  if (!alu) alu = await guild.roles.create({ name: aluName, permissions: [] });
  return { prof, ayu, alu };
}