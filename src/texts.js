// -----------------------------------------------------------------------------
// Every text the integration sends to Gladys, in the four languages of the
// Gladys interface: feature names, connection status, errors, the "Test the
// connection" report, scene action and widget messages. German says "du",
// Spanish "usted"; the vocabulary follows the Gladys interface. Brand names
// (Z-Way, Z-Wave) are not translated. test/i18n.test.js checks every table.
// -----------------------------------------------------------------------------

export const LANGUAGE_FALLBACK = 'en';

/** Text of a multi-language object in `language`, English otherwise. */
export const pick = (text, language) => text[language] ?? text[LANGUAGE_FALLBACK];

/** Same object, every language rendered by `render(text, language)`. */
export const each = (text, render) =>
  Object.fromEntries(Object.entries(text).map(([lang, value]) => [lang, render(value, lang)]));

/**
 * An error whose message is the multi-language object: Gladys shows it in
 * red, in the language of the user (a returned message shows in green).
 */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.name = 'ActionFailure';
    this.message = text;
  }
}

// Feature names, by the `name` of src/zway/profiles.js. Fixed when the user
// adds the device.
export const NAMES = {
  en: {
    switch: 'Switch',
    siren: 'Siren',
    light: 'Light',
    brightness: 'Brightness',
    color: 'Color',
    position: 'Position',
    shutter: 'Shutter',
    opening: 'Opening',
    motion: 'Motion',
    leak: 'Water leak',
    smoke: 'Smoke',
    co: 'Carbon monoxide',
    tamper: 'Tamper',
    input: 'Sensor',
    temperature: 'Temperature',
    humidity: 'Humidity',
    luminosity: 'Illuminance',
    uv: 'UV index',
    co2: 'CO2',
    pressure: 'Air pressure',
    power: 'Power',
    energy: 'Energy',
    voltage: 'Voltage',
    current: 'Current',
    setpoint: 'Target temperature',
    lock: 'Lock',
    battery: 'Battery',
    scene: 'Scene',
    button: 'Button',
  },
  fr: {
    switch: 'Interrupteur',
    siren: 'Sirène',
    light: 'Lumière',
    brightness: 'Intensité lumineuse',
    color: 'Couleur',
    position: 'Position',
    shutter: 'Volet',
    opening: 'Ouverture',
    motion: 'Mouvement',
    leak: "Fuite d'eau",
    smoke: 'Fumée',
    co: 'Monoxyde de carbone',
    tamper: 'Sabotage',
    input: 'Capteur',
    temperature: 'Température',
    humidity: 'Humidité',
    luminosity: 'Éclairement',
    uv: 'Indice UV',
    co2: 'CO2',
    pressure: 'Pression atmosphérique',
    power: 'Puissance',
    energy: 'Énergie',
    voltage: 'Tension',
    current: 'Courant',
    setpoint: 'Consigne',
    lock: 'Serrure',
    battery: 'Batterie',
    scene: 'Scène',
    button: 'Bouton',
  },
  de: {
    switch: 'Schalter',
    siren: 'Sirene',
    light: 'Licht',
    brightness: 'Helligkeit',
    color: 'Farbe',
    position: 'Position',
    shutter: 'Rollladen',
    opening: 'Öffnung',
    motion: 'Bewegung',
    leak: 'Wasserleck',
    smoke: 'Rauch',
    co: 'Kohlenmonoxid',
    tamper: 'Sabotage',
    input: 'Sensor',
    temperature: 'Temperatur',
    humidity: 'Luftfeuchtigkeit',
    luminosity: 'Beleuchtungsstärke',
    uv: 'UV-Index',
    co2: 'CO2',
    pressure: 'Luftdruck',
    power: 'Leistung',
    energy: 'Energie',
    voltage: 'Spannung',
    current: 'Strom',
    setpoint: 'Solltemperatur',
    lock: 'Schloss',
    battery: 'Batterie',
    scene: 'Szene',
    button: 'Taste',
  },
  es: {
    switch: 'Interruptor',
    siren: 'Sirena',
    light: 'Luz',
    brightness: 'Brillo',
    color: 'Color',
    position: 'Posición',
    shutter: 'Persiana',
    opening: 'Apertura',
    motion: 'Movimiento',
    leak: 'Fuga de agua',
    smoke: 'Humo',
    co: 'Monóxido de carbono',
    tamper: 'Sabotaje',
    input: 'Sensor',
    temperature: 'Temperatura',
    humidity: 'Humedad',
    luminosity: 'Iluminancia',
    uv: 'Índice UV',
    co2: 'CO2',
    pressure: 'Presión atmosférica',
    power: 'Potencia',
    energy: 'Energía',
    voltage: 'Tensión',
    current: 'Corriente',
    setpoint: 'Temperatura objetivo',
    lock: 'Cerradura',
    battery: 'Batería',
    scene: 'Escena',
    button: 'Botón',
  },
};

export const CONNECTION_TEXT = {
  noHost: {
    en: 'Enter the address of Z-Way in the configuration.',
    fr: "Saisissez l'adresse de Z-Way dans la configuration.",
    de: 'Gib die Adresse von Z-Way in der Konfiguration ein.',
    es: 'Introduzca la dirección de Z-Way en la configuración.',
  },
  invalidHost: {
    en: 'The address of Z-Way is not valid (e.g. 192.168.1.20 or http://192.168.1.20:8083).',
    fr: "L'adresse de Z-Way n'est pas valide (ex. 192.168.1.20 ou http://192.168.1.20:8083).",
    de: 'Die Adresse von Z-Way ist ungültig (z. B. 192.168.1.20 oder http://192.168.1.20:8083).',
    es: 'La dirección de Z-Way no es válida (p. ej. 192.168.1.20 o http://192.168.1.20:8083).',
  },
};

// By ERROR_KINDS of src/zway/client.js.
export const ERROR_TEXT = {
  unreachable: {
    en: 'Z-Way does not answer: check its address and that it is running.',
    fr: "Z-Way ne répond pas : vérifiez son adresse et qu'il est bien démarré.",
    de: 'Z-Way antwortet nicht: Prüfe die Adresse und ob es läuft.',
    es: 'Z-Way no responde: compruebe su dirección y que esté en marcha.',
  },
  not_zway: {
    en: 'Something answers at this address, but not the Z-Way API (port 8083 by default).',
    fr: "Quelque chose répond à cette adresse, mais pas l'API de Z-Way (port 8083 par défaut).",
    de: 'Unter dieser Adresse antwortet etwas, aber nicht die Z-Way-API (standardmäßig Port 8083).',
    es: 'Algo responde en esta dirección, pero no la API de Z-Way (puerto 8083 por defecto).',
  },
  auth: {
    en: 'Z-Way refused the user, the password or the token.',
    fr: "Z-Way a refusé l'utilisateur, le mot de passe ou le jeton.",
    de: 'Z-Way hat den Benutzer, das Passwort oder das Token abgelehnt.',
    es: 'Z-Way ha rechazado el usuario, la contraseña o el token.',
  },
  forbidden: {
    en: 'This Z-Way user is not allowed to do this.',
    fr: "Cet utilisateur de Z-Way n'a pas le droit de le faire.",
    de: 'Dieser Z-Way-Benutzer darf das nicht.',
    es: 'Este usuario de Z-Way no tiene permiso para hacerlo.',
  },
  not_found: {
    en: 'This device no longer exists in Z-Way.',
    fr: "Cet appareil n'existe plus dans Z-Way.",
    de: 'Dieses Gerät gibt es in Z-Way nicht mehr.',
    es: 'Este dispositivo ya no existe en Z-Way.',
  },
  api: {
    en: 'Z-Way answered with an error.',
    fr: 'Z-Way a répondu par une erreur.',
    de: 'Z-Way hat mit einem Fehler geantwortet.',
    es: 'Z-Way ha respondido con un error.',
  },
};

export const ACTION_TEXT = {
  notConfigured: CONNECTION_TEXT.noHost,
  unknownDevice: {
    en: 'This device is not known to the integration yet: search again in the Discovery tab.',
    fr: "Cet appareil n'est pas encore connu de l'intégration : relancez une recherche dans l'onglet Découverte.",
    de: 'Dieses Gerät kennt die Integration noch nicht: Suche im Tab Entdeckung erneut.',
    es: 'La integración aún no conoce este dispositivo: vuelva a buscar en la pestaña Descubrimiento.',
  },
  readOnly: {
    en: 'This feature cannot be controlled from Gladys.',
    fr: 'Cette fonctionnalité ne se commande pas depuis Gladys.',
    de: 'Diese Funktion lässt sich nicht von Gladys aus steuern.',
    es: 'Esta función no se puede controlar desde Gladys.',
  },
  noScene: {
    en: 'Give the name of a Z-Way scene.',
    fr: "Indiquez le nom d'une scène de Z-Way.",
    de: 'Gib den Namen einer Z-Way-Szene an.',
    es: 'Indique el nombre de una escena de Z-Way.',
  },
  sceneNotFound: {
    en: (name) => `No Z-Way scene is named "${name}".`,
    fr: (name) => `Aucune scène de Z-Way ne s'appelle « ${name} ».`,
    de: (name) => `Keine Z-Way-Szene heißt „${name}“.`,
    es: (name) => `Ninguna escena de Z-Way se llama «${name}».`,
  },
  sceneStarted: {
    en: (name) => `Z-Way scene "${name}" activated.`,
    fr: (name) => `Scène Z-Way « ${name} » activée.`,
    de: (name) => `Z-Way-Szene „${name}“ aktiviert.`,
    es: (name) => `Escena de Z-Way «${name}» activada.`,
  },
};

export const REPORT_TEXT = {
  en: (devices, scenes) =>
    `Connected to Z-Way: ${devices} device(s) for Gladys, ${scenes} scene(s).`,
  fr: (devices, scenes) =>
    `Connecté à Z-Way : ${devices} appareil(s) pour Gladys, ${scenes} scène(s).`,
  de: (devices, scenes) =>
    `Mit Z-Way verbunden: ${devices} Gerät(e) für Gladys, ${scenes} Szene(n).`,
  es: (devices, scenes) =>
    `Conectado a Z-Way: ${devices} dispositivo(s) para Gladys, ${scenes} escena(s).`,
};

export const INIT_FAILED = {
  en: 'The integration could not start: see its logs.',
  fr: "L'intégration n'a pas pu démarrer : consultez ses journaux.",
  de: 'Die Integration konnte nicht starten: Sieh in ihre Protokolle.',
  es: 'La integración no ha podido iniciarse: consulte sus registros.',
};
