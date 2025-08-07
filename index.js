require('dotenv').config();
const { Client, GatewayIntentBits, PermissionsBitField, SlashCommandBuilder, Routes, REST, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType } = require('discord.js');
const db = require('./db');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers
  ]
});

client.once('ready', () => {
  console.log(`🤖 Bot aktif: ${client.user.tag}`);
});

// Slash komutları kaydı
const commands = [
  new SlashCommandBuilder()
    .setName('kayıt')
    .setDescription('Kullanıcıyı kayıt eder')
    .addUserOption(opt => opt.setName('kullanici').setDescription('Kayıt edilecek kişi').setRequired(true))
    .addStringOption(opt => opt.setName('steam').setDescription('Steam profili').setRequired(true))
    .addStringOption(opt => opt.setName('isim').setDescription('İsim').setRequired(true))
    .addStringOption(opt => opt.setName('yas').setDescription('Yaş').setRequired(true))
    .addStringOption(opt => opt.setName('nick').setDescription('Nick').setRequired(true)),

  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Bir kullanıcıyı sunucudan atar')
    .addUserOption(opt => opt.setName('kullanici').setDescription('Atılacak kişi').setRequired(true)),

  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Bir kullanıcıyı sunucudan banlar')
    .addUserOption(opt => opt.setName('kullanici').setDescription('Banlanacak kişi').setRequired(true)),

  new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Bir kullanıcının banını kaldırır')
    .addStringOption(opt => opt.setName('tag').setDescription('KullanıcıTag: isim#1234').setRequired(true)),

  new SlashCommandBuilder()
    .setName('ticket-panel')
    .setDescription('Ticket paneli kurar'),

  new SlashCommandBuilder()
    .setName('kayıtlar')
    .setDescription('Tüm kayıtlı kullanıcıları listeler (admin)')
];

const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);

client.on('ready', async () => {
  try {
    await rest.put(
      Routes.applicationCommands(client.user.id),
      { body: commands }
    );
    console.log('✅ Slash komutları yüklendi.');
  } catch (e) {
    console.error('❌ Komut yüklenemedi:', e);
  }
});

// Slash komutları
client.on('interactionCreate', async interaction => {
  if (!interaction.isChatInputCommand()) return;

  const { commandName } = interaction;

  // /kayıt
  if (commandName === 'kayıt') {
    const member = interaction.options.getUser('kullanici');
    const guildMember = await interaction.guild.members.fetch(member.id);
    const steam = interaction.options.getString('steam');
    const isim = interaction.options.getString('isim');
    const yas = interaction.options.getString('yas');
    const nick = interaction.options.getString('nick');

    try {
      await guildMember.setNickname(`${isim} | ${yas}`);
      const rol = interaction.guild.roles.cache.find(r => r.name === "Kayıtlı");
      if (rol) await guildMember.roles.add(rol);

      db.kullaniciKaydet(member.id, steam, isim, yas, nick);

      const embed = new EmbedBuilder()
        .setTitle('✅ Kayıt Başarılı')
        .addFields(
          { name: 'Kullanıcı', value: `<@${member.id}>`, inline: true },
          { name: 'Steam', value: steam },
          { name: 'İsim', value: isim, inline: true },
          { name: 'Yaş', value: yas, inline: true },
          { name: 'Nick', value: nick }
        )
        .setColor(0x2ecc71)
        .setTimestamp();

      interaction.reply({ embeds: [embed] });
    } catch (err) {
      console.error(err);
      interaction.reply({ content: '❌ Kayıt başarısız oldu.', ephemeral: true });
    }
  }

  // /kick
  if (commandName === 'kick') {
    if (!interaction.member.permissions.has(PermissionsBitField.Flags.KickMembers))
      return interaction.reply({ content: '❌ Yetkin yok.', ephemeral: true });

    const member = interaction.options.getUser('kullanici');
    const guildMember = await interaction.guild.members.fetch(member.id);
    await guildMember.kick();
    interaction.reply(`🚪 ${member.tag} sunucudan atıldı.`);
  }

  // /ban
  if (commandName === 'ban') {
    if (!interaction.member.permissions.has(PermissionsBitField.Flags.BanMembers))
      return interaction.reply({ content: '❌ Yetkin yok.', ephemeral: true });

    const member = interaction.options.getUser('kullanici');
    const guildMember = await interaction.guild.members.fetch(member.id);
    await guildMember.ban();
    interaction.reply(`🔨 ${member.tag} sunucudan banlandı.`);
  }

  // /unban
  if (commandName === 'unban') {
    if (!interaction.member.permissions.has(PermissionsBitField.Flags.BanMembers))
      return interaction.reply({ content: '❌ Yetkin yok.', ephemeral: true });

    const tag = interaction.options.getString('tag');
    const [name, discrim] = tag.split('#');
    const bans = await interaction.guild.bans.fetch();
    const user = bans.find(u => u.user.username === name && u.user.discriminator === discrim);
    if (!user) return interaction.reply('Kullanıcı bulunamadı.');

    await interaction.guild.members.unban(user.user.id);
    interaction.reply(`✅ ${user.user.tag} unbanlandı.`);
  }

  // /ticket-panel
  if (commandName === 'ticket-panel') {
    const buton = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('ticket_ac')
        .setLabel('🎫 Ticket Aç')
        .setStyle(ButtonStyle.Primary)
    );

    const embed = new EmbedBuilder()
      .setTitle('🎫 Destek Sistemi')
      .setDescription('Aşağıdaki butona tıklayarak ticket açabilirsin.')
      .setColor(0x00b0f4);

    await interaction.reply({ embeds: [embed], components: [buton] });
  }

  // /kayıtlar
  if (commandName === 'kayıtlar') {
    if (!interaction.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return interaction.reply({ content: '❌ Bu komut sadece yöneticilere özel.', ephemeral: true });

    const kayitlar = db.tumKayitlar();
   
