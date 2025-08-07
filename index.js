const { Client, GatewayIntentBits, Partials, ActionRowBuilder, SelectMenuBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
require('dotenv').config();

const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
    partials: [Partials.Channel]
});

const guildId = process.env.GUILD_ID;
const supportRoleId = process.env.SUPPORT_ROLE_ID;

client.once('ready', () => {
    console.log(`${client.user.tag} is ready!`);
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isStringSelectMenu()) return;

    if (interaction.customId === 'select_support_category') {
        const selected = interaction.values[0];

        // Ticket kanal adı örneği
        const channelName = `ticket-${interaction.user.username.toLowerCase()}`;

        // Aynı isimde ticket var mı kontrol et
        const existingChannel = interaction.guild.channels.cache.find(c => c.name === channelName);
        if (existingChannel) {
            return interaction.reply({ content: `Zaten bir ticketın var: ${existingChannel}`, ephemeral: true });
        }

        // Ticket kanalı oluştur
        const channel = await interaction.guild.channels.create({
            name: channelName,
            type: ChannelType.GuildText,
            permissionOverwrites: [
                {
                    id: interaction.guild.id,
                    deny: [PermissionFlagsBits.ViewChannel],
                },
                {
                    id: interaction.user.id,
                    allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
                },
                {
                    id: supportRoleId,
                    allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
                }
            ],
            reason: `Ticket açıldı: ${selected} - ${interaction.user.tag}`
        });

        await interaction.reply({ content: `Ticket kanalı oluşturuldu: ${channel}`, ephemeral: true });

        channel.send(`Merhaba ${interaction.user}, destek talebiniz alınmıştır. Kategoriniz: **${selected}**`);
    }
});

client.on('messageCreate', async message => {
    if (message.content === '!ticket' && message.guild) {
        const selectMenu = new SelectMenuBuilder()
            .setCustomId('select_support_category')
            .setPlaceholder('Lütfen destek talebi nedeninizi seçiniz.')
            .addOptions([
                {
                    label: 'Satın Alım',
                    description: 'Küçük skin veya yetki alımı için.',
                    value: 'Satın Alım',
                    emoji: '🌟'
                },
                {
                    label: 'Bug & Şikayet Bildir',
                    description: 'Bug veya Şikayet bildirmek için.',
                    value: 'Bug & Şikayet Bildir',
                    emoji: '🛠️'
                },
                {
                    label: 'Diğer',
                    description: 'Diğer sebeplerden dolayı ticket açıyorsanız.',
                    value: 'Diğer',
                    emoji: '❓'
                }
            ]);

        const row = new ActionRowBuilder().addComponents(selectMenu);

        message.channel.send({
            content: '**NOVA JB - DESTEK SISTEMI**\n\n👋 **Merhaba!** Aşağıdan ihtiyacın olan destek kategorisini seçerek bize ulaşabilirsin.\n\n📌 **Ticket Kuralları:**\n🔒 Yanlış kategoriye açılan talepler kapatılır\n🎯 Yetkililere etiket atma',
            components: [row]
        });
    }
});

client.login(process.env.TOKEN);
