const express = require('express');
const app = express();

app.get('/', (req, res) => {
  res.send('Bot online!');
});

const PORT = process.env.PORT || 8000;
app.listen(PORT, () => {
  console.log(`Servidor de salud escuchando en el puerto ${PORT}`);
});

require('dotenv').config();
// --- IMPORTACIONES ÚNICAS ---
const { 
    Client, 
    GatewayIntentBits, 
    Collection, 
    Events, 
    Partials, 
    EmbedBuilder, 
    ActionRowBuilder, 
    ButtonBuilder, 
    ButtonStyle, 
    ComponentType 
} = require('discord.js');
const fs = require('fs');
const path = require('path');
const db = require('./db.js');
const { activeGames } = require('./slash/imposter.js'); // Importación del juego

const { commandPermissions } = db;

// CONFIGURACIÓN DE SEGURIDAD GLOBAL
const DEVELOPERS = ['1442784860170096711']; // <--- CAMBIA ESTO POR TU ID
const ADMIN_PREFIX_COMMANDS = ['config', 'tag'];
const ADMIN_SLASH_COMMANDS = ['dar-spins', 'quitar-spins', 'dar-coins', 'quitar-coins', 'admin', 'radmin'];

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessageReactions
    ],
    partials: [Partials.Message, Partials.Channel, Partials.Reaction]
});

client.commands = new Collection();
const prefixes = ["Jarvis ", "Jarvis", "edy ", "Edy ", "edy", "Edy", ".", "Yarvis ", "Yarvis"];

// CARGA DE COMANDOS
const loadCommands = (dir) => {
    const fullPath = path.join(__dirname, dir);
    if (fs.existsSync(fullPath)) {
        const files = fs.readdirSync(fullPath).filter(file => file.endsWith('.js'));
        for (const file of files) {
            const command = require(path.join(fullPath, file));
            const name = command.name || (command.data && command.data.name);
            if (name) client.commands.set(name.toLowerCase(), command);
        }
    }
};

loadCommands('commands');
loadCommands('slash');

client.once('ready', () => {
    console.log(`Bot listo como ${client.user.tag}`);
});

// EVENTO: BIENVENIDA
client.on(Events.GuildCreate, async (guild) => {
    const channel = guild.channels.cache.find(c => 
        c.type === 0 && c.permissionsFor(guild.members.me).has('SendMessages')
    );
    if (channel) {
        const welcome = new EmbedBuilder()
            .setTitle("Hola, soy Eduardo BS un bot hecho por e_rcju")
            .setDescription(`Saludos, soy **${client.user.username}**. He sido desplegado en **${guild.name}** con éxito.\n\nAdministradores, contacten al desarrollador para configurar el mando con \`/admin\`. Para saber más pueden usar \`.help\``)
            .setColor("#2b2d31")
            .setThumbnail(client.user.displayAvatarURL())
            .setTimestamp();
        channel.send({ embeds: [welcome] });
    }
});

// EVENTO: INTERACCIONES (SLASH)
client.on(Events.InteractionCreate, async interaction => {
    if (!interaction.isChatInputCommand()) return;
    const command = client.commands.get(interaction.commandName);
    if (!command) return;

    // Filtro de Seguridad para Slash
    if (ADMIN_SLASH_COMMANDS.includes(interaction.commandName)) {
        const isDev = DEVELOPERS.includes(interaction.user.id);
        const serverConfig = db.configDB[interaction.guild.id];
        const hasAdminRole = serverConfig?.adminRole && interaction.member.roles.cache.has(serverConfig.adminRole);
        
        if (!isDev && !hasAdminRole) {
            return interaction.reply({ content: "⚠️ Acceso denegado: Protocolo restringido al personal autorizado.", ephemeral: true });
        }
    }

    try { 
        // Pasamos interaction, user y db para que tus juegos no den error
        const user = db.getUser(interaction.user.id);
        await command.execute(interaction, user, db); 
    } catch (error) {
        console.error(error);
        if (!interaction.replied) await interaction.reply({ content: 'Fallo en los sistemas internos.', ephemeral: true });
    }
});

// EVENTO: MENSAJES
client.on(Events.MessageCreate, async (message) => {
    if (message.author.bot || !message.guild) return;

    // --- LÓGICA DE COMANDOS ---
    const contentLower = message.content.toLowerCase();
    const prefix = prefixes.find(p => contentLower.startsWith(p.toLowerCase()));

    if (prefix) {
        const args = message.content.slice(prefix.length).trim().split(/ +/);
        const commandName = args.shift().toLowerCase();
        const command = client.commands.get(commandName) || client.commands.find(cmd => cmd.aliases && cmd.aliases.includes(commandName));

        if (command) {
            const isDev = DEVELOPERS.includes(message.author.id);
            const isOwner = message.author.id === message.guild.ownerId;
            const serverConfig = db.configDB[message.guild.id];
            const hasAdminRole = serverConfig?.adminRole && message.member.roles.cache.has(serverConfig.adminRole);

            if (ADMIN_PREFIX_COMMANDS.includes(command.name.toLowerCase()) && !isDev && !isOwner && !hasAdminRole) {
                return message.reply("Acceso denegado.");
            }

            try {
                const user = db.getUser(message.author.id);
                return await command.execute(message, args, user, db);
            } catch (error) {
                console.error(error);
                return message.channel.send("Fallo en sistemas internos.");
            }
        }
    }

    // Respuestas automáticas
    if (message.mentions.users.has(client.user.id) && !message.reference) return message.reply("bro encuerate y manda foto 👀");
    
    const gatillos = ["q", "que", "k", "ke"];
    if (gatillos.includes(message.content.toLowerCase().trim())) {
        const emojiServidor = message.guild.emojis.cache.find(e => e.name === 'fangato');
        return message.reply(emojiServidor ? `so ${emojiServidor}` : "so 🧀");
    }
});

// EVENTOS DE SNIPES (BORRADOS Y EDICIONES)
// --- SISTEMA DE SNIPES (BORRADOS) ---
client.on('messageDelete', async (message) => {
    if (message.author?.bot || !message.guild) return;
    
    const reacciones = message.reactions.cache.map(r => {
        const usuarios = r.users.cache.filter(u => !u.bot).map(u => `<@${u.id}>`).join(', ');
        return usuarios ? `${usuarios} reaccionaron con ${r.emoji}` : null;
    }).filter(r => r !== null);

    let channelSnipes = db.snipes.get(message.channel.id) || [];
    if (!Array.isArray(channelSnipes)) channelSnipes = [];

    channelSnipes.unshift({
        content: message.content || "Mensaje sin texto",
        author: {
            id: message.author.id,
            tag: message.author.tag,
            // Guardamos la URL como texto para que no de error después
            avatar: message.author.displayAvatarURL({ dynamic: true }) 
        },
        reacciones: reacciones.join('\n') || "Nadie reaccionó",
        timestamp: new Date(),
        image: message.attachments.first()?.proxyURL || null
    });

    if (channelSnipes.length > 7) channelSnipes.pop();
    db.snipes.set(message.channel.id, channelSnipes);
    db.saveAll();
});

// --- SISTEMA DE ESNIPES (EDICIONES) ---
client.on('messageUpdate', (oldMsg, newMsg) => {
    if (oldMsg.author?.bot || !oldMsg.guild || oldMsg.content === newMsg.content) return;
    
    let channelEsnipes = db.esnipes.get(oldMsg.channel.id) || [];
    if (!Array.isArray(channelEsnipes)) channelEsnipes = [];

    channelEsnipes.unshift({ 
        type: 'edit', 
        oldContent: oldMsg.content || "Sin texto", 
        newContent: newMsg.content || "Sin texto", 
        author: {
            id: oldMsg.author.id,
            tag: oldMsg.author.tag,
            avatar: oldMsg.author.displayAvatarURL({ dynamic: true })
        }, 
        timestamp: new Date() 
    });

    if (channelEsnipes.length > 7) channelEsnipes.pop();
    db.esnipes.set(oldMsg.channel.id, channelEsnipes);
    db.saveAll();
});

// --- HISTORIAL DE REACCIONES ELIMINADAS ---
client.on('messageReactionRemove', async (reaction, user) => {
    if (user.bot) return;
    if (reaction.partial) { try { await reaction.fetch(); } catch (e) { return; } }

    const channelId = reaction.message.channel.id;
    let history = db.esnipes.get(channelId + "_reac_history") || [];
    if (!Array.isArray(history)) history = [];

    let msgEntry = history.find(m => m.id === reaction.message.id);
    if (!msgEntry) {
        msgEntry = { 
            id: reaction.message.id, 
            author: {
                id: reaction.message.author.id,
                tag: reaction.message.author.tag
            }, 
            content: reaction.message.content || "Mensaje (emoji/archivo)", 
            users: [] 
        };
        history.unshift(msgEntry);
    }
    
    msgEntry.users.push({ id: user.id, tag: user.tag, emoji: reaction.emoji.toString() });
    
    if (history.length > 10) history.pop();
    db.esnipes.set(channelId + "_reac_history", history);
    db.saveAll();
});

client.login(process.env.TOKEN);