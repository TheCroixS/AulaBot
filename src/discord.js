import { REST, Routes, SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionsBitField } from 'discord.js';
import { loadYaml } from '../config.js';
// No need to import stripDiacritics here
import { sendEmbed } from './publish.js';

/**
 * Asegura que roles y canales existan según la taxonomía.
 * @param {Guild} guild
 * @param {Object} taxonomy
 */
export async function ensureGuildSetup(guild, taxonomy) {
  // Crear roles base
  const baseRoles = ['Administrador', 'Investigador', 'Estudiante', 'Invitado'];
  for (const roleName of baseRoles) {
    let role = guild.roles.cache.find((r) => r.name === roleName);
    if (!role) {
      role = await guild.roles.create({ name: roleName, permissions: [] });
      console.log(`Rol creado: ${roleName}`);
    }
  }
  // Crear roles de categorías
  for (const cat of Object.keys(taxonomy.categories)) {
    const { ping_roles } = taxonomy.categories[cat];
    for (const roleName of ping_roles || []) {
      let role = guild.roles.cache.find((r) => r.name === roleName);
      if (!role) {
        await guild.roles.create({ name: roleName, permissions: [] });
        console.log(`Rol creado: ${roleName}`);
      }
    }
  }
  // Crear canales
  for (const cat of Object.keys(taxonomy.categories)) {
    const { channel } = taxonomy.categories[cat];
    let chan = guild.channels.cache.find((c) => c.name === channel);
    if (!chan) {
      chan = await guild.channels.create({ name: channel, type: 0 }); // 0 = GuildText
      console.log(`Canal creado: ${channel}`);
    }
  }
  // Canal fallback
  const fallback = taxonomy.routing?.fallback;
  if (fallback) {
    let chan = guild.channels.cache.find((c) => c.name === fallback.channel);
    if (!chan) {
      await guild.channels.create({ name: fallback.channel, type: 0 });
      console.log(`Canal creado: ${fallback.channel}`);
    }
  }
}

/**
 * Registra comandos slash en el guild indicado.
 * @param {string} appId
 * @param {string} guildId
 */
export async function registerSlashCommands(appId, guildId) {
  const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
  const commands = [];
  commands.push(
    new SlashCommandBuilder()
      .setName('suscribir')
      .setDescription('Suscríbete a un tema (rol)')
      .addStringOption((opt) =>
        opt
          .setName('tema')
          .setDescription('Nombre del tema (rol)')
          .setRequired(true)
      )
      .toJSON()
  );

  // Setup servidor: crea estructura de Comunidad, reglas y bienvenida
  commands.push(
    new SlashCommandBuilder()
      .setName('setup-servidor')
      .setDescription('Crea categorías y canales básicos (reglas, bienvenida, ayuda) y publica las reglas con botón de aceptación.')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
      .toJSON()
  );

  // Setup carrera: lee archivo YAML y crea estructura académica
  commands.push(
    new SlashCommandBuilder()
      .setName('setup-carrera')
      .setDescription('Crea categorías, cursos y roles según un archivo de malla YAML')
      .addStringOption((opt) =>
        opt.setName('archivo').setDescription('Nombre del archivo YAML (ej. malla_icom.yaml)').setRequired(true)
      )
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
      .toJSON()
  );
  commands.push(
    new SlashCommandBuilder()
      .setName('desuscribir')
      .setDescription('Desuscríbete de un tema (rol)')
      .addStringOption((opt) =>
        opt
          .setName('tema')
          .setDescription('Nombre del tema (rol)')
          .setRequired(true)
      )
      .toJSON()
  );
  commands.push(
    new SlashCommandBuilder()
      .setName('forzar-actualizacion')
      .setDescription('Forzar actualización de fuentes y publicación')
      .addStringOption((opt) =>
        opt
          .setName('fuente')
          .setDescription('Nombre de la fuente o "todas"')
          .setRequired(false)
      )
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
      .toJSON()
  );
  commands.push(
    new SlashCommandBuilder()
      .setName('estado')
      .setDescription('Mostrar el estado del bot')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
      .toJSON()
  );
  commands.push(
    new SlashCommandBuilder()
      .setName('test-clasificar')
      .setDescription('Clasificar manualmente un título y descripción (admin)')
      .addStringOption((opt) =>
        opt.setName('titulo').setDescription('Título de la noticia').setRequired(true)
      )
      .addStringOption((opt) =>
        opt.setName('resumen').setDescription('Resumen o contenido').setRequired(true)
      )
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
      .toJSON()
  );
  await rest.put(Routes.applicationGuildCommands(appId, guildId), { body: commands });
  console.log('Comandos slash registrados');
}

/**
 * Maneja interacciones de slash commands.
 * @param {import('discord.js').Interaction} interaction
 * @param {Object} taxonomy
 */
export async function handleInteractions(interaction, taxonomy) {
  if (!interaction.isChatInputCommand()) return;
  const { commandName } = interaction;
  if (commandName === 'suscribir' || commandName === 'desuscribir') {
    const tema = interaction.options.getString('tema');
    const guild = interaction.guild;
    const member = interaction.member;
    const role = guild.roles.cache.find((r) => r.name.toLowerCase() === tema.toLowerCase());
    if (!role) {
      await interaction.reply({ content: `No se encontró el rol **${tema}**.`, ephermal: true });
      return;
    }
    if (commandName === 'suscribir') {
      await member.roles.add(role);
      await interaction.reply({ content: `Te has suscrito a **${role.name}**.`, ephermal: true });
    } else {
      await member.roles.remove(role);
      await interaction.reply({ content: `Has eliminado tu suscripción a **${role.name}**.`, ephermal: true });
    }
  } else if (commandName === 'forzar-actualizacion') {
    // TODO: manejar forzar actualización llamando scheduler inmediatamente
    await interaction.reply({ content: 'Esta función aún no está implementada.', ephermal: true });
  } else if (commandName === 'estado') {
    // TODO: mostrar estado actual; placeholder
    await interaction.reply({ content: 'Estado: implementado parcialmente.', ephermal: true });
  } else if (commandName === 'test-clasificar') {
    // test classification; we import classify and router
    const title = interaction.options.getString('titulo');
    const summary = interaction.options.getString('resumen');
    const { classify } = await import('./classify.js');
    const { routeItem } = await import('./router.js');
    const item = { title, summary };
    const confidences = classify(item, taxonomy.categories);
    const routes = routeItem(item, taxonomy);
    let msg = 'Clasificación:\n';
    for (const [cat, conf] of Object.entries(confidences.confidences || {})) {
      msg += `- ${cat}: ${(conf).toFixed(2)}\n`;
    }
    msg += '\nSe publicaría en:\n';
    routes.forEach((r) => {
      msg += `- ${r.category} → #${r.channel} (confianza ${(r.confidence).toFixed(2)})\n`;
    });
    await interaction.reply({ content: msg, ephermal: true });
  } else if (commandName === 'setup-servidor') {
    const guild = interaction.guild;
    await interaction.deferReply({ ephermal: true });
    try {
      await setupServer(guild);
      await interaction.editReply({ content: 'Estructura de servidor creada y reglas publicadas.' });
    } catch (err) {
      console.error(err);
      await interaction.editReply({ content: 'Error durante setup-servidor: ' + err.message });
    }
  } else if (commandName === 'setup-carrera') {
    const fileName = interaction.options.getString('archivo');
    const guild = interaction.guild;
    await interaction.deferReply({ ephermal: true });
    try {
      await setupCarrera(guild, fileName);
      await interaction.editReply({ content: `Carrera configurada según ${fileName}.` });
    } catch (err) {
      console.error(err);
      await interaction.editReply({ content: 'Error durante setup-carrera: ' + err.message });
    }
  }
  // Botón de aceptación de reglas
  if (interaction.isButton()) {
    if (interaction.customId === 'accept_rules') {
      const guild = interaction.guild;
      const member = interaction.member;
      let role = guild.roles.cache.find((r) => r.name === 'Miembro');
      if (!role) {
        role = await guild.roles.create({ name: 'Miembro', permissions: [] });
      }
      await member.roles.add(role);
      await interaction.reply({ content: '¡Gracias por aceptar las reglas! Ahora tienes acceso al servidor.', ephermal: true });
    }
  }
}

/**
 * Crea categorías y canales básicos para la comunidad y publica reglas con botón.
 * @param {Guild} guild
 */
async function setupServer(guild) {
  // Crear rol Miembro si no existe
  let memberRole = guild.roles.cache.find((r) => r.name === 'Miembro');
  if (!memberRole) {
    memberRole = await guild.roles.create({ name: 'Miembro', permissions: [] });
  }
  // Crear rol Invitado (para usuarios nuevos sin aceptar reglas)
  let guestRole = guild.roles.cache.find((r) => r.name === 'Invitado');
  if (!guestRole) {
    guestRole = await guild.roles.create({ name: 'Invitado', permissions: [] });
  }
  // Crear categoría Comunidad
  const catName = '🛡️ comunidad';
  let communityCategory = guild.channels.cache.find((c) => c.name === catName && c.type === 4);
  if (!communityCategory) {
    communityCategory = await guild.channels.create({ name: catName, type: 4 });
  }
  // Crear canales
  const channelsInfo = [
    { name: 'reglas', topic: 'Reglamento y Código de Conducta', onlyRead: true },
    { name: 'bienvenida', topic: 'Bienvenida a los nuevos miembros', onlyRead: true },
    { name: 'anuncios', topic: 'Anuncios generales del servidor', onlyRead: true },
    { name: 'ayuda-y-tickets', topic: 'Soporte y creación de tickets', onlyRead: false }
  ];
  const channels = {};
  for (const info of channelsInfo) {
    let ch = guild.channels.cache.find((c) => c.name === info.name && c.parentId === communityCategory.id);
    if (!ch) {
      ch = await guild.channels.create({ name: info.name, type: 0, topic: info.topic, parent: communityCategory.id });
    }
    channels[info.name] = ch;
    // Permisos: todos pueden ver reglas/bienvenida con limitaciones, solo Miembro puede ver otros?
    const overwrites = [];
    // Denegar a @everyone ver canales excepto reglas/ayuda; luego permitir a Miembro
    if (info.name === 'reglas' || info.name === 'ayuda-y-tickets') {
      overwrites.push({ id: guild.roles.everyone.id, allow: [PermissionsBitField.Flags.ViewChannel] });
    } else {
      overwrites.push({ id: guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] });
    }
    overwrites.push({ id: memberRole.id, allow: [PermissionsBitField.Flags.ViewChannel] });
    overwrites.push({ id: guestRole.id, allow: [PermissionsBitField.Flags.ViewChannel] });
    // Admin role always can view
    const adminRole = guild.roles.cache.find((r) => r.name === 'Administrador');
    if (adminRole) {
      overwrites.push({ id: adminRole.id, allow: [PermissionsBitField.Flags.ViewChannel] });
    }
    await ch.permissionOverwrites.set(overwrites);
  }
  // Publicar reglas y botón en #reglas
  const reglasChannel = channels['reglas'];
  // Eliminar mensajes previos del bot para no duplicar
  const botMsgs = (await reglasChannel.messages.fetch({ limit: 50 })).filter((m) => m.author.id === guild.client.user.id);
  for (const msg of botMsgs.values()) {
    await msg.delete().catch(() => {});
  }
  const embed = new EmbedBuilder()
    .setTitle('Reglamento y Código de Conducta')
    .setDescription('**Respeto y conducta:** No se tolerarán insultos, discriminación o acoso.\n' +
      '**Propiedad intelectual:** El material compartido es sólo para uso interno, no distribuir fuera del servidor.\n' +
      '**Integridad académica:** Prohibido plagio y trampas.\n' +
      '**Privacidad:** No publiques datos personales de otros sin consentimiento.\n' +
      '**Uso de canales:** Usa cada canal para su propósito; revisa la descripción.\n' +
      '**Moderación:** Los moderadores pueden advertir o expulsar según la gravedad.\n\n' +
      'Pulsa **Acepto** para confirmar que has leído y aceptado estas reglas.')
    .setColor(0x228B22)
    .setFooter({ text: 'Versión 1.0' });
  const button = new ButtonBuilder()
    .setCustomId('accept_rules')
    .setLabel('Acepto')
    .setStyle(ButtonStyle.Success);
  const row = new ActionRowBuilder().addComponents(button);
  await reglasChannel.send({ embeds: [embed], components: [row] });
}

/**
 * Configura una carrera y sus cursos según archivo YAML.
 * @param {Guild} guild
 * @param {string} fileName
 */
async function setupCarrera(guild, fileName) {
  // Leer YAML desde raíz del proyecto
  const data = await loadYaml(new URL(`../${fileName}`, import.meta.url));
  if (!data || !data.carrera || !data.plan) {
    throw new Error('El archivo de malla es inválido.');
  }
  const careerName = data.carrera.nombre;
  const careerCode = data.carrera.codigo;
  // Crear rol de carrera
  const careerRoleName = `Carrera | ${careerName}`;
  let careerRole = guild.roles.cache.find((r) => r.name === careerRoleName);
  if (!careerRole) {
    careerRole = await guild.roles.create({ name: careerRoleName, permissions: [] });
  }
  // Crear roles de cohortes
  const cohortRoles = {};
  for (const coh of data.carrera.cohortes || []) {
    const roleName = coh;
    let role = guild.roles.cache.find((r) => r.name === roleName);
    if (!role) {
      role = await guild.roles.create({ name: roleName, permissions: [] });
    }
    cohortRoles[coh] = role;
  }
  // Crear categoría de carrera
  const careerCatName = `🎓 ${careerName} (${careerCode})`;
  let careerCat = guild.channels.cache.find((c) => c.name === careerCatName && c.type === 4);
  if (!careerCat) {
    careerCat = await guild.channels.create({ name: careerCatName, type: 4 });
  }
  // Crear categorías y cursos por año
  for (const [ano, ramos] of Object.entries(data.plan)) {
    // Crear categoría de año
    const anoCatName = `📘 ${careerCode} — ${ano}`;
    let anoCat = guild.channels.cache.find((c) => c.name === anoCatName && c.type === 4);
    if (!anoCat) {
      anoCat = await guild.channels.create({ name: anoCatName, type: 4, parent: careerCat.id });
    }
    for (const ramo of ramos) {
      const sigla = ramo.sigla;
      const nombre = ramo.nombre;
      await createCourse(guild, sigla, nombre, anoCat, careerCode);
    }
  }
}

/**
 * Crea categoría y canales para un curso específico.
 * @param {Guild} guild
 * @param {string} sigla
 * @param {string} nombre
 * @param {CategoryChannel} parentCat Categoría donde se ubicarán los cursos
 * @param {string} careerCode Código de carrera
 */
async function createCourse(guild, sigla, nombre, parentCat, careerCode) {
  const catName = `📚 ${sigla.toLowerCase()}`;
  let courseCat = guild.channels.cache.find((c) => c.name === catName && c.type === 4);
  if (!courseCat) {
    courseCat = await guild.channels.create({ name: catName, type: 4, parent: parentCat.id });
  }
  // Crear roles scoped
  const roles = await ensureScopedRoles(guild, sigla);
  // Aplicar permisos por categoría
  await applyCourseOverwrites(courseCat, roles, guild);
  // Crear canales dentro de la categoría
  const channelDefs = [
    { name: `anuncios-${sigla.toLowerCase()}`, topic: `Anuncios de ${sigla}` },
    { name: `clases-${sigla.toLowerCase()}`, topic: `Material y clases de ${sigla}` },
    { name: `dudas-${sigla.toLowerCase()}`, topic: `Dudas y consultas de ${sigla}` },
    { name: `recursos-${sigla.toLowerCase()}`, topic: `Recursos y enlaces de ${sigla}` },
    { name: `entregas-${sigla.toLowerCase()}`, topic: `Tareas y entregas de ${sigla}` }
  ];
  for (const def of channelDefs) {
    let ch = guild.channels.cache.find((c) => c.name === def.name && c.parentId === courseCat.id);
    if (!ch) {
      ch = await guild.channels.create({ name: def.name, type: 0, topic: def.topic, parent: courseCat.id });
    }
    // Sincronizar permisos con la categoría
    await ch.lockPermissions();
  }
}

async function ensureScopedRoles(guild, sigla) {
  const profName = `Profesor | Curso:${sigla}`;
  const ayuName = `Ayudante | Curso:${sigla}`;
  const aluName = `Alumno | Curso:${sigla}`;
  const basePerms = [];
  let prof = guild.roles.cache.find((r) => r.name === profName);
  let ayu = guild.roles.cache.find((r) => r.name === ayuName);
  let alu = guild.roles.cache.find((r) => r.name === aluName);
  if (!prof) prof = await guild.roles.create({ name: profName, permissions: basePerms });
  if (!ayu) ayu = await guild.roles.create({ name: ayuName, permissions: basePerms });
  if (!alu) alu = await guild.roles.create({ name: aluName, permissions: basePerms });
  return { prof, ayu, alu };
}

async function applyCourseOverwrites(category, roles, guild) {
  const overwrites = [];
  // Denegar a everyone ver
  overwrites.push({ id: guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] });
  // Permisos para Profesor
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
  // Permisos para Ayudante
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
  // Permisos para Alumno
  overwrites.push({ id: roles.alu.id, allow: [
    PermissionsBitField.Flags.ViewChannel,
    PermissionsBitField.Flags.SendMessages,
    PermissionsBitField.Flags.CreatePublicThreads,
    PermissionsBitField.Flags.SendMessagesInThreads,
    PermissionsBitField.Flags.ReadMessageHistory,
    PermissionsBitField.Flags.AddReactions
  ] });
  // Admin role
  const adminRole = guild.roles.cache.find((r) => r.name === 'Administrador');
  if (adminRole) {
    overwrites.push({ id: adminRole.id, allow: [PermissionsBitField.Flags.ViewChannel] });
  }
  await category.permissionOverwrites.set(overwrites);
}