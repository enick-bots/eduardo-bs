const { 
    SlashCommandBuilder, 
    EmbedBuilder, 
    ActionRowBuilder, 
    ButtonBuilder, 
    ButtonStyle, 
    ComponentType, 
    MessageFlags 
} = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('duel-penalties')
        .setDescription('Retar a un duelo de penaltis a otro usuario')
        .addUserOption(opt => opt.setName('user').setDescription('Tu oponente').setRequired(true))
        .addIntegerOption(opt => opt.setName('rondas').setDescription('Número de rondas').addChoices(
            { name: '1 Ronda', value: 1 },
            { name: '3 Rondas', value: 3 },
            { name: '5 Rondas', value: 5 }
        ).setRequired(true)),

    async execute(interaction, user, db) {
        const oponente = interaction.options.getUser('user');
        const rondasMax = interaction.options.getInteger('rondas');

        if (oponente.bot || oponente.id === interaction.user.id) {
            return interaction.reply({ 
                content: "No puedes jugar contra ti mismo o un bot.", 
                flags: [MessageFlags.Ephemeral] 
            });
        }

        // --- FASE 1: INVITACIÓN ---
        const embedReto = new EmbedBuilder()
            .setTitle("🏟️ DESAFÍO DE PENALTIS")
            .setDescription(`${interaction.user} ha retado a ${oponente} a un duelo de **${rondasMax}** rondas.\n\n${oponente}, ¿aceptas el duelo?`)
            .setColor("#FEE75C");

        const rowReto = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('acep').setLabel('Aceptar').setStyle(ButtonStyle.Success),
            new ButtonBuilder().setCustomId('rech').setLabel('Rechazar').setStyle(ButtonStyle.Danger)
        );

        // Usamos withResponse para evitar el warning de fetchReply
        const response = await interaction.reply({ 
            content: `${oponente}`, 
            embeds: [embedReto], 
            components: [rowReto],
            withResponse: true 
        });
        const msg = response.resource.message;

        const colReto = msg.createMessageComponentCollector({ filter: i => i.user.id === oponente.id, time: 30000 });

        colReto.on('collect', async i => {
            if (i.customId === 'rech') {
                colReto.stop();
                return i.update({ content: "❌ El duelo fue rechazado.", embeds: [], components: [] });
            }

            // --- FASE 2: SELECCIÓN DE ROLES ---
            const embedRoles = new EmbedBuilder()
                .setTitle("🧤 ¿Quién empieza tirando?")
                .setDescription(`${interaction.user} y ${oponente}, elijan su posición inicial.`)
                .setColor("#3498db");

            const rowRoles = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('tirar').setLabel('Tirar primero').setStyle(ButtonStyle.Primary),
                new ButtonBuilder().setCustomId('atajar').setLabel('Atajar primero').setStyle(ButtonStyle.Secondary)
            );

            await i.update({ embeds: [embedRoles], components: [rowRoles] });

            const colRoles = msg.createMessageComponentCollector({ 
                filter: idx => [interaction.user.id, oponente.id].includes(idx.user.id), 
                time: 30000 
            });
            
            let tirador, portero;

            colRoles.on('collect', async i2 => {
                if (i2.customId === 'tirar') {
                    tirador = i2.user;
                    portero = i2.user.id === interaction.user.id ? oponente : interaction.user;
                } else {
                    portero = i2.user;
                    tirador = i2.user.id === interaction.user.id ? oponente : interaction.user;
                }
                colRoles.stop();
                iniciarDuelo(msg, tirador, portero, rondasMax, interaction, db);
            });
        });
    }
};

// --- FASE 3: LÓGICA DEL DUELO ---
async function iniciarDuelo(msg, inicialTirador, inicialPortero, max, originalInt, db) {
    let tirador = inicialTirador, portero = inicialPortero;
    let marcador = { [inicialTirador.id]: 0, [inicialPortero.id]: 0 };
    let turnoActual = 1; // 1 = Ida, 2 = Vuelta
    let rondaActual = 1;

    async function jugarTurno() {
        const rows = [
            new ActionRowBuilder().addComponents([1,2,3].map(n => new ButtonBuilder().setCustomId(`btn_${n}`).setLabel('🥅').setStyle(ButtonStyle.Secondary))),
            new ActionRowBuilder().addComponents([4,5,6].map(n => new ButtonBuilder().setCustomId(`btn_${n}`).setLabel('🥅').setStyle(ButtonStyle.Secondary))),
            new ActionRowBuilder().addComponents([7,8,9].map(n => new ButtonBuilder().setCustomId(`btn_${n}`).setLabel('🥅').setStyle(ButtonStyle.Secondary))),
            new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('confirmar').setLabel('Confirmar Jugada').setStyle(ButtonStyle.Success).setDisabled(true))
        ];

        const embedTurno = new EmbedBuilder()
            .setTitle(`⚽ Ronda ${rondaActual} | Turno de ${tirador.username}`)
            .setDescription(`**Tirador:** ${tirador}\n**Portero:** ${portero}\n\nElijan sus posiciones en secreto (Botones Efímeros).`)
            .addFields({ name: "Marcador", value: `<@${inicialTirador.id}>: **${marcador[inicialTirador.id]}**\n<@${inicialPortero.id}>: **${marcador[inicialPortero.id]}**` })
            .setColor("#2b2d31");

        await msg.edit({ embeds: [embedTurno], components: [] });

        let eleccionTirador = null;
        let eleccionesPortero = [];

        const prompt = await msg.channel.send({ 
            content: `🧤 ${portero}, elige **3 zonas**.\n⚽ ${tirador}, elige **1 zona**.`,
            components: rows 
        });

        const collector = prompt.createMessageComponentCollector({ 
            filter: idx => [tirador.id, portero.id].includes(idx.user.id),
            time: 60000 
        });

        collector.on('collect', async i => {
            if (i.customId === 'confirmar') {
                if (!eleccionTirador || eleccionesPortero.length < 3) {
                    return i.reply({ content: "Faltan elecciones por realizar.", flags: [MessageFlags.Ephemeral] });
                }
                collector.stop();
                const anoto = !eleccionesPortero.includes(eleccionTirador);
                if (anoto) marcador[tirador.id]++;

                await prompt.delete().catch(() => {});

                // Lógica de cambio de turno/ronda
                if (turnoActual === 1) {
                    let temp = tirador; tirador = portero; portero = temp;
                    turnoActual = 2;
                    return jugarTurno();
                } else {
                    if (rondaActual < max) {
                        rondaActual++;
                        turnoActual = 1;
                        let temp = tirador; tirador = portero; portero = temp;
                        return jugarTurno();
                    } else {
                        // FINAL DEL JUEGO
                        const ganoTirador = marcador[inicialTirador.id] > marcador[inicialPortero.id];
                        const empate = marcador[inicialTirador.id] === marcador[inicialPortero.id];

                        const finalEmbed = new EmbedBuilder()
                            .setTitle(empate ? "🤝 EMPATE" : "🏆 ¡TENEMOS UN GANADOR!")
                            .setDescription(`**Marcador Final:**\n<@${inicialTirador.id}>: **${marcador[inicialTirador.id]}**\n<@${inicialPortero.id}>: **${marcador[inicialPortero.id]}**`)
                            .setColor(empate ? "#7289DA" : "#57F287");

                        return msg.edit({ embeds: [finalEmbed], components: [] });
                    }
                }
            }

            // Registro de botones
            const zona = parseInt(i.customId.split('_')[1]);
            if (i.user.id === tirador.id) {
                if (eleccionTirador) return i.reply({ content: "Ya elegiste tu tiro.", flags: [MessageFlags.Ephemeral] });
                eleccionTirador = zona;
                await i.reply({ content: `✅ Tirarás al sector **${zona}**`, flags: [MessageFlags.Ephemeral] });
            } else {
                if (eleccionesPortero.length >= 3) return i.reply({ content: "Ya elegiste 3 zonas.", flags: [MessageFlags.Ephemeral] });
                if (eleccionesPortero.includes(zona)) return i.reply({ content: "Ya marcaste esta zona.", flags: [MessageFlags.Ephemeral] });
                eleccionesPortero.push(zona);
                await i.reply({ content: `✅ Atajando zona **${zona}** (${eleccionesPortero.length}/3)`, flags: [MessageFlags.Ephemeral] });
            }

            // Habilitar confirmar si ambos terminaron
            if (eleccionTirador && eleccionesPortero.length === 3) {
                rows[3].components[0].setDisabled(false);
                await prompt.edit({ components: rows });
            }
        });
    }
    jugarTurno();
}
