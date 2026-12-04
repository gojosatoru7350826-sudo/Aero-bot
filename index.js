const {
  Client,
  GatewayIntentBits,
  AttachmentBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  ChannelType,
  REST,
  Routes,
} = require('discord.js');
const express = require('express');
const fs = require('fs');
const { generateBanner } = require('./banner');

const app = express();
const PORT = process.env.PORT || 3000;
app.get('/', (req, res) => res.send('Aero Multi-Server Banner Bot is online!'));
app.listen(PORT, '0.0.0.0', () => console.log(`Keep-alive server running on port ${PORT}`));

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
});

const DB_FILE = './aero.json';
const loadDB = () => (fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) : {});
const saveDB = (data) => fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));

const setupOptions = (cmd) =>
  cmd
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((o) => o.setName('channel').setDescription('Target channel').addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addAttachmentOption((o) => o.setName('image').setDescription('Upload banner image directly from gallery').setRequired(false))
    .addStringOption((o) => o.setName('background_url').setDescription('Or paste a direct image URL').setRequired(false))
    .addStringOption((o) => o.setName('message').setDescription('Custom message ({user}, {server}, {count})').setRequired(false))
    .addStringOption((o) => o.setName('color').setDescription('Hex text color e.g. #FF5E8E').setRequired(false))
    .addStringOption((o) =>
      o.setName('avatar_position').setDescription('Avatar placement').setRequired(false)
        .addChoices({ name: 'Center (Default)', value: 'center' }, { name: 'Right (For Left-Side Art)', value: 'right' })
    );

const commands = [
  setupOptions(new SlashCommandBuilder().setName('welcome-setup').setDescription('Set up your server’s welcome banner')),
  setupOptions(new SlashCommandBuilder().setName('goodbye-setup').setDescription('Set up your server’s goodbye banner')),
  new SlashCommandBuilder()
    .setName('test-banner')
    .setDescription('Preview your server’s welcome and goodbye banners')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
];

client.once('ready', async () => {
  console.log(`Logged in as ${client.user.tag}`);
  const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);
  await rest.put(Routes.applicationCommands(process.env.CLIENT_ID), { body: commands.map((c) => c.toJSON()) }).catch(console.error);
});

const formatMsg = (tpl, member) =>
  tpl.replace(/{user}/gi, `${member}`).replace(/{server}/gi, member.guild.name).replace(/{count}/gi, `${member.guild.memberCount}`);

client.on('guildMemberAdd', async (member) => {
  const cfg = loadDB()[member.guild.id]?.welcome;
  if (!cfg?.channelId) return;
  const ch = member.guild.channels.cache.get(cfg.channelId);
  if (!ch) return;

  const buf = await generateBanner(member, 'welcome', cfg);
  const file = new AttachmentBuilder(buf, { name: 'welcome.png' });
  const text = formatMsg(cfg.message || 'Welcome {user} to **{server}**! You are member **#{count}** 🎉', member);
  ch.send({ content: text, files: [file] }).catch(console.error);
});

client.on('guildMemberRemove', async (member) => {
  const cfg = loadDB()[member.guild.id]?.goodbye;
  if (!cfg?.channelId) return;
  const ch = member.guild.channels.cache.get(cfg.channelId);
  if (!ch) return;

  const buf = await generateBanner(member, 'goodbye', cfg);
  const file = new AttachmentBuilder(buf, { name: 'goodbye.png' });
  const text = formatMsg(cfg.message || '**{user}** just left **{server}**. We now have **{count}** members.', member);
  ch.send({ content: text, files: [file] }).catch(console.error);
});

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand() || !interaction.guild) return;
  const db = loadDB();
  if (!db[interaction.guild.id]) db[interaction.guild.id] = {};

  if (interaction.commandName === 'welcome-setup' || interaction.commandName === 'goodbye-setup') {
    await interaction.deferReply({ ephemeral: true });
    const type = interaction.commandName === 'welcome-setup' ? 'welcome' : 'goodbye';
    const attachment = interaction.options.getAttachment('image');
    const urlInput = interaction.options.getString('background_url');

    let bgSource = urlInput || db[interaction.guild.id][type]?.bgSource || null;
    if (attachment) {
      const res = await fetch(attachment.url);
      const arrBuf = await res.arrayBuffer();
      const filePath = `./bg_${interaction.guild.id}_${type}.png`;
      fs.writeFileSync(filePath, Buffer.from(arrBuf));
      bgSource = filePath;
    }

    db[interaction.guild.id][type] = {
      channelId: interaction.options.getChannel('channel').id,
      bgSource,
      message: interaction.options.getString('message') || null,
      color: interaction.options.getString('color') || null,
      align: interaction.options.getString('avatar_position') || 'center',
    };
    saveDB(db);
    return interaction.editReply({ content: `✅ **${type.toUpperCase()}** banner saved for **${interaction.guild.name}**! Run \`/test-banner\` to preview.` });
  }

  if (interaction.commandName === 'test-banner') {
    await interaction.deferReply({ ephemeral: true });
    const gCfg = db[interaction.guild.id] || {};
    const wBuf = await generateBanner(interaction.member, 'welcome', gCfg.welcome || {});
    const gBuf = await generateBanner(interaction.member, 'goodbye', gCfg.goodbye || {});
    await interaction.channel.send({
      content: '**Preview: Welcome & Goodbye Banners**',
      files: [
        new AttachmentBuilder(wBuf, { name: 'welcome-preview.png' }),
        new AttachmentBuilder(gBuf, { name: 'goodbye-preview.png' }),
      ],
    });
    return interaction.editReply({ content: '✅ Sent banner previews!' });
  }
});

client.login(process.env.TOKEN).catch((err) => console.error('Discord login error:', err));
