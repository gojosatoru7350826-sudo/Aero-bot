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
app.get('/', (req, res) => res.send('Aero Welcome & Goodbye Bot is online!'));
app.listen(PORT, '0.0.0.0', () => console.log(`Keep-alive server running on port ${PORT}`));

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
});

const DB_FILE = './aero.json';
const loadDB = () => (fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) : {});
const saveDB = (data) => fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));

const commands = [
  new SlashCommandBuilder()
    .setName('welcome-setup')
    .setDescription('Configure Koya-style welcome banners for this server')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((o) => o.setName('channel').setDescription('Welcome channel').addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addStringOption((o) => o.setName('message').setDescription('Text above banner ({user}, {server}, {count})').setRequired(false))
    .addStringOption((o) => o.setName('background_url').setDescription('Direct image URL for banner background').setRequired(false))
    .addStringOption((o) => o.setName('color').setDescription('Hex accent color e.g. #FF5E8E').setRequired(false)),

  new SlashCommandBuilder()
    .setName('goodbye-setup')
    .setDescription('Configure Koya-style goodbye banners for this server')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((o) => o.setName('channel').setDescription('Goodbye channel').addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addStringOption((o) => o.setName('message').setDescription('Text above banner ({user}, {server}, {count})').setRequired(false))
    .addStringOption((o) => o.setName('background_url').setDescription('Direct image URL for banner background').setRequired(false))
    .addStringOption((o) => o.setName('color').setDescription('Hex accent color e.g. #ED4245').setRequired(false)),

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
    const type = interaction.commandName === 'welcome-setup' ? 'welcome' : 'goodbye';
    db[interaction.guild.id][type] = {
      channelId: interaction.options.getChannel('channel').id,
      message: interaction.options.getString('message') || null,
      bgUrl: interaction.options.getString('background_url') || null,
      color: interaction.options.getString('color') || null,
    };
    saveDB(db);
    return interaction.reply({ content: `✅ **${type.toUpperCase()}** banner configured! Run \`/test-banner\` to preview it.`, ephemeral: true });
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
