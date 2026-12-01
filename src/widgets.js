// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`, Gladys 5.1+): the health of the Z-Wave
// network at a glance — devices added to Gladys, devices Z-Way marks as
// failed, low batteries, open doors and windows — and up to four buttons that
// activate Z-Way scenes chosen in the widget settings.
//
// The counts can be hidden (`show_counts`). The scene buttons ask for a
// confirmation: a scene may open a door or arm an alarm, whatever Z-Way does
// with it. Action keys are numbered (`scene_1`...): the core drops a button
// whose key is already taken.
// -----------------------------------------------------------------------------

import { WIDGET_KEY } from './hub.js';
import { ACTION_TEXT, CONNECTION_TEXT, ERROR_TEXT, each } from './texts.js';

export const MAX_SCENE_BUTTONS = 4;
const MAX_BUTTON_LABEL = 24;

export const TEXT = {
  devices: {
    en: 'Devices in Gladys',
    fr: 'Appareils dans Gladys',
    de: 'Geräte in Gladys',
    es: 'Dispositivos en Gladys',
  },
  failed: {
    en: 'Failed devices',
    fr: 'Appareils en échec',
    de: 'Ausgefallene Geräte',
    es: 'Dispositivos con fallo',
  },
  lowBattery: {
    en: 'Low batteries',
    fr: 'Piles faibles',
    de: 'Schwache Batterien',
    es: 'Baterías bajas',
  },
  open: {
    en: 'Open doors and windows',
    fr: 'Portes et fenêtres ouvertes',
    de: 'Offene Türen und Fenster',
    es: 'Puertas y ventanas abiertas',
  },
  noReading: {
    en: 'No reading of Z-Way yet.',
    fr: 'Pas encore de lecture de Z-Way.',
    de: 'Noch keine Abfrage von Z-Way.',
    es: 'Todavía no se ha leído Z-Way.',
  },
};

/** The scene names typed in the widget settings, at most four. */
export function sceneNames(settings) {
  const raw = typeof settings?.scenes === 'string' ? settings.scenes : '';
  const seen = new Set();
  return raw
    .split(/[,;\n]/)
    .map((name) => name.trim())
    .filter((name) => {
      const key = name.toLowerCase();
      if (!name || seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    })
    .slice(0, MAX_SCENE_BUTTONS);
}

const shorten = (text) =>
  text.length > MAX_BUTTON_LABEL ? `${text.slice(0, MAX_BUTTON_LABEL - 1)}…` : text;

function buttons(settings) {
  return sceneNames(settings).map((name, index) => ({
    type: 'button',
    label: shorten(name),
    icon: 'play',
    style: 'secondary',
    action: { key: `scene_${index + 1}`, params: { scene: name }, confirm: true },
  }));
}

export const WIDGETS = {
  [WIDGET_KEY]: {
    async get(hub, { settings = {} } = {}) {
      const summary = hub.summary();
      const components = [];
      if (!summary.configured) {
        components.push({ type: 'text', variant: 'body', text: CONNECTION_TEXT.noHost });
        return { ttl_seconds: 300, components };
      }
      if (summary.error) {
        components.push({
          type: 'text',
          variant: 'body',
          text: ERROR_TEXT[summary.error.kind] ?? ERROR_TEXT.api,
        });
      } else if (!summary.read) {
        components.push({ type: 'text', variant: 'body', text: TEXT.noReading });
      }
      if (summary.read && settings.show_counts !== false) {
        const tone = (value, color) => (value ? color : 'success');
        components.push({
          type: 'status',
          items: [
            { label: TEXT.devices, value: summary.devices, icon: 'cpu' },
            {
              label: TEXT.failed,
              value: summary.failed,
              icon: 'wifi-off',
              color: tone(summary.failed, 'danger'),
            },
            {
              label: TEXT.lowBattery,
              value: summary.lowBattery,
              icon: 'battery',
              color: tone(summary.lowBattery, 'warning'),
            },
            {
              label: TEXT.open,
              value: summary.open,
              icon: 'unlock',
              color: tone(summary.open, 'warning'),
            },
          ],
        });
      }
      components.push(...buttons(settings));
      return { ttl_seconds: 60, components };
    },

    async action(hub, { actionKey, params = {} }) {
      if (!/^scene_\d+$/.test(actionKey)) {
        throw new Error(`Unknown action ${actionKey}`);
      }
      const scene = await hub.activateScene(params.scene);
      return each(ACTION_TEXT.sceneStarted, (text) => text(scene.name));
    },
  },
};
