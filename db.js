const fs = require('fs');
const path = require('path');

// --- FUNCIONES DE CARGA Y GUARDADO ---
function loadJSON(file, defaultValue) {
    try {
        const filePath = path.join(__dirname, file);
        if (fs.existsSync(filePath)) {
            return JSON.parse(fs.readFileSync(filePath, 'utf8'));
        }
    } catch (err) {
        console.error(`Error cargando ${file}:`, err);
    }
    return defaultValue;
}

function saveJSON(file, data) {
    try {
        const filePath = path.join(__dirname, file);
        fs.writeFileSync(filePath, JSON.stringify(data, null, 4));
    } catch (err) {
        console.error(`Error guardando ${file}:`, err);
    }
}

let saveTimeout = null;

// Cargamos la configuración y economía base
let rawConfig = loadJSON('config.json', {});

module.exports = {
    // Bases de datos principales
    configDB: rawConfig,
    // Los Snipes deben ser Maps para que index.js pueda hacer .get() y .set()
    snipes: new Map(),
    esnipes: new Map(),

    /**
     * Obtiene o crea un usuario en la base de datos de configuración/economía
     */
    getUser(userId) {
        if (!this.configDB[userId]) {
            this.configDB[userId] = { coins: 0, spins: 0, level: 1 };
        }
        return this.configDB[userId];
    },

    /**
     * Guarda todos los cambios en los archivos JSON
     */
    saveAll() {
        if (saveTimeout) return;
        saveTimeout = setTimeout(() => {
            saveJSON('config.json', this.configDB);
            saveTimeout = null;
        }, 1000);
    }
};