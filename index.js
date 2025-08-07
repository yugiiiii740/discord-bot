require('dotenv').config();
const { Client, GatewayIntentBits, Partials, Collection, PermissionsBitField, REST, Routes } = require('discord.js');
const sqlite3 = require('sqlite3').verbose();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ],
  partials: [Partials.Channel]
});

// Veritabanı
const db = new sqlite3.Database('./database.sqlite', (err) => {
  if (err) console.error('DB connection error:', err);
  else console.log('SQLite DB connected.');
});

// Tablo oluştur
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS registrations (
    userId TEXT PRIMARY KEY,
    steam TEXT,
    profile TEXT,
    age INTEGER,
    nick TEXT
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS tickets (
    channelId TEXT PRIMARY KEY,
    userId TEXT
  )`);
});

// Komutlar koleksiyonu
client.commands = new Collection();

// Slash komut tanımları
const commands = [
  {
    name: 'register',
    description: 'Kayıt ol - Steam, Profil, Yaş ve Nick',
    options: [
      { name: 'steam', type: 3, description: 'Steam ID veya URL', required: true },
      { name: 'profile', type: 3, description: 'Profil URL veya açıklama', required: true },
      { name: 'age', type: 4, description: 'Yaşınız', required: true },
      { name: 'nick', type: 3, description: 'İstediğiniz nick', required: true },
    ]
  },
  {
    name: 'ticket',
    description: 'Ticket oluştur'
  },
  {
    name: 'close',
    description: 'Ticket kapat',
    options: [
      { name: 'channel', type: 7, description: 'Ticket kanalı', required: false }
    ]
  },
  {
    name: 'kick',
    description: 'Kullanıcıyı at',
    options: [
      { name: 'user', type: 6, description: 'Atılacak kullanıcı', required: true }
    ]
  },
  {
    name: 'ban',
    description: 'Kullanıcıyı banla',
    options: [
      { name: 'user', type: 6, description: 'Banlanacak kullanıcı', required: true }
    ]
  }
];

// Komutları Discord’a kayıt et
client.once('ready', async () => {
  console.log(`Bot hazır! Giriş yapan kullanıcı: ${client.user.tag}`);

  const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);
  try {
    await rest.put(
      Routes.applicationCommands(client.user.id),
      { body: commands }
    );
    console.log('Slash komutları yüklendi.');
  } catch (error) {
    console.error(error);
  }
});

client.on('interactionCreate', async interaction => {
  if (!interaction.isChatInputCommand()) return;

  const { commandName } = interaction;

  // Register komutu
  if (commandName === 'register') {
    const steam = interaction.options.getString('steam');
    const profile = interaction.options.getString('profile');
    const age = interaction.options.getInteger('age');
    const nick = interaction.options.getString('nick');

    db.run(
      `INSERT OR REPLACE INTO registrations (userId, steam, profile, age, nick) VALUES (?, ?, ?, ?, ?)`,
      [interaction.user.id, steam, profile, age, nick],
      (err) => {
        if (err) {
          interaction.reply({ content: 'Kayıt sırasında hata oluştu.', ephemeral: true });
          console.error(err);
        } else {
          interaction.reply({ content: `Başarıyla kayıt oldunuz!\nSteam: ${steam}\nProfil: ${profile}\nYaş: ${age}\nNick: ${nick}`, ephemeral: true });
        }
      }
    );
  }

  // Ticket aç
  else if (commandName === 'ticket') {
    // Ticket zaten varsa engelle
    db.get(`SELECT * FROM tickets WHERE userId = ?`, [interaction.user.id], async (err, row) => {
      if (err) {
        return interaction.reply({ content: 'Hata oluştu.', ephemeral: true });
      }
      if (row) {
        return interaction.reply({ content: `Zaten bir ticketınız var: <#${row.channelId}>`, ephemeral: true });
      }

      // Yeni ticket kanalı oluştur
      const guild = interaction.guild;
      const channel = await guild.channels.create({
        name: `ticket-${interaction.user.username}`,
        type: 0, // GUILD_TEXT
        permissionOverwrites: [
          {
            id: guild.roles.everyone.id,
            deny: [PermissionsBitField.Flags.ViewChannel]
          },
          {
            id: interaction.user.id,
            allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages]
          }
        ]
      });

      // DB'ye kayıt et
      db.run(`INSERT INTO tickets (channelId, userId) VALUES (?, ?)`, [channel.id, interaction.user.id]);

      channel.send(`Merhaba ${interaction.user}, ticket açtınız! Yetkililer en kısa sürede ilgilenecektir.`);
      interaction.reply({ content: `Ticket açıldı: ${channel}`, ephemeral: true });
    });
  }

  // Ticket kapat
  else if (commandName === 'close') {
    const targetChannel = interaction.options.getChannel('channel') || interaction.channel;
    db.get(`SELECT * FROM tickets WHERE channelId = ?`, [targetChannel.id], async (err, row) => {
      if (err) {
        return interaction.reply({ content: 'Hata oluştu.', ephemeral: true });
      }
      if (!row) {
        return interaction.reply({ content: 'Bu kanal bir ticket kanalı değil.', ephemeral: true });
      }

      await targetChannel.delete();
      db.run(`DELETE FROM tickets WHERE channelId = ?`, [targetChannel.id]);
      if (interaction.channel.id !== targetChannel.id) {
        interaction.reply({ content: 'Ticket kapatıldı.', ephemeral: true });
      }
    });
  }

  // Kick komutu
  else if (commandName === 'kick') {
    if (!interaction.member.permissions.has(PermissionsBitField.Flags.KickMembers)) {
      return interaction.reply({ content: 'Bunu yapmaya yetkin yok.', ephemeral: true });
    }
    const user = interaction.options.getUser('user');
    const member = interaction.guild.members.cache.get(user.id);
    if (!member) return interaction.reply({ content: 'Kullanıcı bulunamadı.', ephemeral: true });

    member.kick().then(() => {
      interaction.reply({ content: `${user.tag} sunucudan atıldı.` });
    }).catch(() => {
      interaction.reply({ content: 'Atma işlemi başarısız.' });
    });
  }

  // Ban komutu
  else if (commandName === 'ban') {
    if (!interaction.member.permissions.has(PermissionsBitField.Flags.BanMembers)) {
      return interaction.reply({ content: 'Bunu yapmaya yetkin yok.', ephemeral: true });
    }
    const user = interaction.options.getUser('user');

    interaction.guild.members.ban(user.id).then(() => {
      interaction.reply({ content: `${user.tag} banlandı.` });
    }).catch(() => {
      interaction.reply({ content: 'Banlama işlemi başarısız.' });
    });
  }
});

client.login(process.env.TOKEN);
