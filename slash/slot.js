const { SlashCommandBuilder, EmbedBuilder, ButtonBuilder, ActionRowBuilder, ButtonStyle, MessageFlags, ComponentType } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('play')
        .setDescription('Centro de juegos y apuestas')
        .addSubcommand(sub => sub.setName('blackjack')
            .setDescription('🃏 Blackjack: Gana a la casa (x1.8)')
            .addIntegerOption(opt => opt.setName('amount').setDescription('Apuesta').setMinValue(0).setMaxValue(500)))
        .addSubcommand(sub => sub.setName('snake')
            .setDescription('🐍 Snake: Sobrevive y crece (x1.5)')
            .addIntegerOption(opt => opt.setName('amount').setDescription('Apuesta').setMinValue(0).setMaxValue(500)))
        .addSubcommand(sub => sub.setName('slots')
            .setDescription('🎰 Slots: La suerte del casino')
            .addIntegerOption(opt => opt.setName('amount').setDescription('Apuesta').setMinValue(0).setMaxValue(500)))
        .addSubcommand(sub => sub.setName('penaltis')
            .setDescription('⚽ Penaltis: Tanda con rondas')
            .addStringOption(opt => opt.setName('dificultad').setDescription('Nivel').setRequired(true).addChoices(
                { name: 'Fácil (x1.1)', value: 'easy' },
                { name: 'Medio (x1.8)', value: 'mid' },
                { name: 'Difícil (x3.5)', value: 'hard' }
            ))
            .addIntegerOption(opt => opt.setName('amount').setDescription('Apuesta').setMinValue(0).setMaxValue(500))
            .addIntegerOption(opt => opt.setName('rondas').setDescription('Número de tiros').addChoices(
                { name: '1 Ronda', value: 1 },
                { name: '3 Rondas', value: 3 },
                { name: '5 Rondas', value: 5 }
            ))),

    async execute(interaction, user, db) {
        const sub = interaction.options.getSubcommand();
        const amount = interaction.options.getInteger('amount') || 0;
        const esGratis = amount === 0;

        // Validación global de saldo
        if (!esGratis && user.coins < amount) {
            return interaction.reply({ content: `No tienes suficientes ${db.emoji}. Saldo: ${user.coins}`, flags: [MessageFlags.Ephemeral] });
        }

        // --- LÓGICA BLACKJACK ---
        if (sub === 'blackjack') {
            if (!esGratis) user.coins -= amount;
            const palos = ['♠️', '♥️', '♣️', '♦️'], valores = ["2","3","4","5","6","7","8","9","10","J","Q","K","A"];
            const dar = () => ({ val: valores[Math.floor(Math.random()*13)], palo: palos[Math.floor(Math.random()*4)] });
            const calc = (m) => {
                let p = 0, a = 0;
                m.forEach(c => { if(c.val === "A") a++; else p += (isNaN(c.val) ? 10 : parseInt(c.val)); });
                for(let i=0; i<a; i++) p += (p + 11 <= 21) ? 11 : 1;
                return p;
            };
            const render = (m) => m.map(c => `\`${c.val}${c.palo}\``).join(' ');

            let manoU = [dar(), dar()], manoD = [dar()];
            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('h').setLabel('Pedir').setStyle(ButtonStyle.Primary),
                new ButtonBuilder().setCustomId('s').setLabel('Plantarse').setStyle(ButtonStyle.Secondary)
            );

            const embed = new EmbedBuilder().setTitle('🃏 Blackjack').setColor('#2b2d31')
                .addFields({ name: 'Tú', value: `${render(manoU)}\nTotal: ${calc(manoU)}`, inline: true }, { name: 'Dealer', value: `${render(manoD)} ??`, inline: true });

            const msg = await interaction.reply({ embeds: [embed], components: [row], fetchReply: true });
            const col = msg.createMessageComponentCollector({ filter: i => i.user.id === interaction.user.id, time: 40000 });

            col.on('collect', async i => {
                if (i.customId === 'h') {
                    manoU.push(dar());
                    if (calc(manoU) > 21) {
                        col.stop(); db.saveAll();
                        return i.update({ embeds: [new EmbedBuilder().setTitle('💥 Te pasaste').setDescription(`${render(manoU)}\nTotal: ${calc(manoU)}\n\nSaldo: ${user.coins} ${db.emoji}`).setColor('#ED4245')], components: [] });
                    }
                    await i.update({ embeds: [new EmbedBuilder().setTitle('🃏 Blackjack').setColor('#2b2d31').addFields({ name: 'Tú', value: `${render(manoU)}\nTotal: ${calc(manoU)}`, inline: true }, { name: 'Dealer', value: `${render(manoD)} ??`, inline: true })] });
                } else {
                    col.stop();
                    while(calc(manoD) < 17) manoD.push(dar());
                    let pU = calc(manoU), pD = calc(manoD), res = (pD > 21 || pU > pD) ? 'Ganaste' : (pU === pD ? 'Empate' : 'Perdiste');
                    if(!esGratis) { if(res==='Ganaste') user.coins += Math.floor(amount * 1.8); else if(res==='Empate') user.coins += amount; db.saveAll(); }
                    await i.update({ embeds: [new EmbedBuilder().setTitle(res).setColor(res === 'Ganaste' ? '#57F287' : '#2b2d31').addFields({ name: 'Tú', value: `\`${pU}\``, inline: true }, { name: 'Dealer', value: `\`${pD}\``, inline: true }).setFooter({ text: `Saldo: ${user.coins} ${db.emoji}` })], components: [] });
                }
            });
        }

        // --- LÓGICA SNAKE ---
        if (sub === 'snake') {
            if (!esGratis) user.coins -= amount;
            let x = 2, y = 2, fx = 0, fy = 0, pts = 0, dir = 'right', cuerpo = [{x:2, y:2}];
            const genF = () => { fx = Math.floor(Math.random()*5); fy = Math.floor(Math.random()*5); };
            genF();
            const draw = () => {
                let b = "";
                for (let i=0; i<5; i++) {
                    for (let j=0; j<5; j++) {
                        if (cuerpo.some(p => p.x === j && p.y === i)) b += "🟢";
                        else if (fx === j && fy === i) b += "🍎";
                        else b += "⬛";
                    } b += "\n";
                } return b;
            };
            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('up').setEmoji('⬆️').setStyle(ButtonStyle.Secondary),
                new ButtonBuilder().setCustomId('down').setEmoji('⬇️').setStyle(ButtonStyle.Secondary),
                new ButtonBuilder().setCustomId('left').setEmoji('⬅️').setStyle(ButtonStyle.Secondary),
                new ButtonBuilder().setCustomId('right').setEmoji('➡️').setStyle(ButtonStyle.Secondary)
            );
            await interaction.reply({ embeds: [new EmbedBuilder().setTitle('🐍 Snake').setDescription(draw()).setColor('#57F287')], components: [row] });
            const col = interaction.channel.createMessageComponentCollector({ filter: i => i.user.id === interaction.user.id, time: 60000 });
            const game = setInterval(async () => {
                if (dir==='up') y--; if (dir==='down') y++; if (dir==='left') x--; if (dir==='right') x++;
                if (x<0 || x>4 || y<0 || y>4 || cuerpo.some(p => p.x === x && p.y === y)) {
                    clearInterval(game); col.stop();
                    const premio = (pts >= 50 && !esGratis) ? Math.floor(amount * 1.5) : 0;
                    user.coins += premio; db.saveAll();
                    return interaction.editReply({ content: `💥 Game Over. Puntos: ${pts}\nSaldo: ${user.coins} ${db.emoji}`, embeds: [], components: [] });
                }
                cuerpo.unshift({x, y});
                if (x === fx && y === fy) { pts += 10; genF(); } else cuerpo.pop();
                await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(`Puntos: ${pts}`).setDescription(draw()).setColor('#57F287')] });
            }, 2200);
            col.on('collect', async i => { dir = i.customId; await i.deferUpdate(); });
        }

        // --- LÓGICA SLOTS (ANIMADO EN EMBED) ---
        if (sub === 'slots') {
            const tieneSpins = user.spins > 0;
            const costoExtra = tieneSpins ? 0 : 50;
            if (!esGratis) {
                if (tieneSpins) user.spins -= 1;
                else user.coins -= (50 + amount);
            }

            const items = ['🍎', '🔔', '🎰', '🍒', '🍋', '💎'];
            const embedAnim = new EmbedBuilder().setTitle('🎰 GIRANDO...').setColor('#FEE75C');
            await interaction.reply({ embeds: [embedAnim], fetchReply: true });

            for (let i = 0; i < 3; i++) {
                const anim = [items[Math.floor(Math.random()*6)], items[Math.floor(Math.random()*6)], items[Math.floor(Math.random()*6)]];
                embedAnim.setDescription(`**[ ${anim.join(' | ')} ]**\n\n*La suerte está echada...*`);
                await new Promise(res => setTimeout(res, 800));
                await interaction.editReply({ embeds: [embedAnim] });
            }

            const r = [items[Math.floor(Math.random()*6)], items[Math.floor(Math.random()*6)], items[Math.floor(Math.random()*6)]];
            let mult = 0, msj = "", col = '#5865F2';

            if (r[0] === r[1] && r[1] === r[2]) { mult = 5; msj = `🔥 **JACKPOT x5!** +${Math.floor(amount*mult)}`; col = '#FFD700'; }
            else if (r[0] === r[1] || r[1] === r[2] || r[0] === r[2]) { mult = 2; msj = `✨ **PAR x2!** +${Math.floor(amount*mult)}`; col = '#57F287'; }
            else {
                const perd = (Math.random() * 3).toFixed(1);
                if (!esGratis && !tieneSpins) user.coins -= Math.floor(amount * perd);
                msj = tieneSpins ? "💀 Mala suerte, pero el spin te salvó." : `💀 Perdiste extra x${perd}`; col = '#ED4245';
            }

            if (mult > 0) user.coins += Math.floor(amount * mult);
            db.saveAll();

            const finalEmbed = new EmbedBuilder().setTitle('🎰 RESULTADO').setColor(col)
                .setDescription(`**[ ${r.join(' | ')} ]**\n\n${msj}`)
                .setFooter({ text: `Saldo: ${user.coins} | Spins: ${user.spins}` });
            await interaction.editReply({ embeds: [finalEmbed] });
        }

             // --- LÓGICA PENALTIS (OPTIMIZADA CON GIFS) ---
        if (sub === 'penaltis') {
            const dif = interaction.options.getString('dificultad') || 'mid';
            const rondasMax = interaction.options.getInteger('rondas') || 3;
            let ronda = 1, gU = 0, gP = 0;
            
            // Configuración: s = cantidad de espacios que tapa el portero (1-9), m = multiplicador
            const cfg = { 
                easy: { s: 3, m: 1.1 }, 
                mid: { s: 5, m: 1.8 }, 
                hard: { s: 7, m: 3.5 } 
            };
            
            if (!esGratis) {
                user.coins -= amount; 
                db.saveAll();
            }

            // Lógica para que el portero elija posiciones aleatorias según la dificultad
            const getPortero = () => { 
                let p = []; 
                while(p.length < cfg[dif].s) { 
                    let n = Math.floor(Math.random() * 9) + 1; 
                    if(!p.includes(n)) p.push(n); 
                } return p; 
            };

            // Generación de la portería (Botones 3x3)
            const genRow = (nums) => new ActionRowBuilder().addComponents(
                nums.map(n => new ButtonBuilder().setCustomId(`p${n}`).setLabel('🥅').setStyle(ButtonStyle.Secondary))
            );
            const rows = [genRow([1,2,3]), genRow([4,5,6]), genRow([7,8,9])];

            const embed = new EmbedBuilder()
                .setTitle('⚽ TANDA DE PENALTIS')
                .setDescription(`Ronda: **${ronda}/${rondasMax}**\nMarcador: 👤 **${gU} - ${gP}** 🧤\n\n*¡Elige un sector de la portería para tirar!*`)
                .setColor('#3498db');

            const msg = await interaction.reply({ embeds: [embed], components: rows, fetchReply: true });
            const col = msg.createMessageComponentCollector({ filter: i => i.user.id === interaction.user.id, time: 60000 });

            col.on('collect', async i => {
                const tiro = parseInt(i.customId.replace('p', ''));
                const portero = getPortero();
                const anoto = !portero.includes(tiro);
                
                if (anoto) gU++;
                // El rival tira (50% de probabilidad de anotar)
                if (Math.random() > 0.5) gP++;

                // Verificar si el juego termina
                if (ronda >= rondasMax && gU !== gP) {
                    col.stop();
                    const gano = gU > gP;
                    let premio = (gano && !esGratis) ? Math.floor(amount * cfg[dif].m) : 0;
                    
                    if (gano) user.coins += premio;
                    db.saveAll();

                    // GIFs de resultado
                    const gifVictoria = "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExeTBrdDh2YWgzNzk4NGd3NTA5cGh5Z2ZiY3JyOHV3Z2JyaWdtd3htdCZlcD12MV9naWZzX3NlYXJjaCZjdD1n/ORjPQ0Fc43cp3hDzef/giphy.gif";
                  const gifDerrota = "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExZzloeTZmdms1Zmo5NWhhZWZzYmZ0dGxhNGRkaDdsdXJ2MnR5NjV1MiZlcD12MV9naWZzX3NlYXJjaCZjdD1n/obBRY85qHrHIOX7TsF/giphy.gif";


                    const finalEmbed = new EmbedBuilder()
                        .setTitle(gano ? '🏆 ¡VICTORIA!' : '❌ DERROTA')
                        .setDescription(`Marcador Final: 👤 **${gU} - ${gP}** 🧤\n\n${gano ? `💰 ¡Has ganado **${premio} ${db.emoji}**!` : '💸 Has perdido tu apuesta...'}`)
                        .setImage(gano ? gifVictoria : gifDerrota)
                        .setColor(gano ? '#57F287' : '#ED4245')
                        .setFooter({ text: `Saldo actual: ${user.coins} ${db.emoji}` });

                    return i.update({ embeds: [finalEmbed], components: [] });
                }

                // Si el juego sigue, actualizar marcador y avanzar ronda
                ronda++;
                const feedbackEmbed = new EmbedBuilder()
                    .setTitle(anoto ? '⚽ ¡GOOOL!' : '🧤 ¡ATAJADO!')
                    .setDescription(`Ronda: **${ronda > rondasMax ? 'MUERTE SÚBITA' : `${ronda}/${rondasMax}`}**\nMarcador: 👤 **${gU} - ${gP}** 🧤\n\n*¡Sigue pateando!*`)
                    .setColor(anoto ? '#57F287' : '#ED4245');

                await i.update({ embeds: [feedbackEmbed] });
            });
        }
    }
};
