const { EmbedBuilder } = require('discord.js');

module.exports = {
    name: "snipe",
    aliases: ["s"],
    // Asegúrate de recibir 'db' si lo usas desde el index, 
    // aunque aquí usas la importación directa, lo cual también funciona.
    async execute(message, args, user, db) {
        // Usamos db.snipes para mantener la consistencia con tu sistema
        const channelSnipes = db.snipes.get(message.channel.id);

        if (!channelSnipes || !Array.isArray(channelSnipes) || channelSnipes.length === 0) {
            return message.reply("Señor, no hay registros de mensajes borrados en este sector.");
        }

        const index = parseInt(args[0]) - 1 || 0;
        const targetSnipe = channelSnipes[index];

        if (!targetSnipe) {
            return message.reply(`Solo tengo guardados ${channelSnipes.length} mensajes eliminados.`);
        }

        const embed = new EmbedBuilder()
            .setColor('#d62525')
            .setAuthor({ 
                name: targetSnipe.author.tag, 
                // CAMBIO CLAVE: Ahora usamos .avatar directamente porque ya es una URL de texto
                iconURL: targetSnipe.author.avatar 
            })
            .setDescription(targetSnipe.content || "*(Mensaje sin texto)*")
            .setFooter({ text: `Protocolo de recuperación ${index + 1}/${channelSnipes.length}` })
            .setTimestamp(new Date(targetSnipe.timestamp)); // Aseguramos que sea un objeto Date

        // Si el mensaje borrado tenía reacciones guardadas en el index, las mostramos
        if (targetSnipe.reacciones && targetSnipe.reacciones !== "Nadie reaccionó") {
            embed.addFields({ name: "Reacciones detectadas:", value: targetSnipe.reacciones });
        }

        if (targetSnipe.image) {
            embed.setImage(targetSnipe.image);
        }

        return message.channel.send({ embeds: [embed] });
    }
};