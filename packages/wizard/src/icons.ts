/**
 * The line icons of the wizard, drawn in the file: no icon files, no network. Each icon is one SVG path
 * in a 16 by 16 box, drawn with a line of 1.5 and round ends. No DOM here: the check of a sidecar and
 * the editor read the names.
 */

/** The icons of the wizard itself (buttons, states). A sidecar can use them too. */
const UI_ICONS: Record<string, string> = {
  chevron: 'M6 3.5 10.5 8 6 12.5',
  back: 'M10 3.5 5.5 8 10 12.5',
  check: 'M3.5 8.5 6.5 11.5 12.5 4.5',
  cross: 'M4 4l8 8M12 4l-8 8',
  question: 'M6 6.2a2 2 0 1 1 3 1.7c-.7.4-1 .8-1 1.6M8 11.9v.1',
  dash: 'M4 8h8',
  clock: 'M8 4.5V8l2.2 1.6M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z',
  wrench: 'M9.5 2.5a3.5 3.5 0 0 0-3.2 4.9L2.5 11.2l2.3 2.3 3.8-3.8a3.5 3.5 0 0 0 4.9-3.2l-2.2 1.7-1.8-1.8 1.7-2.2a3.5 3.5 0 0 0-1.7-1.7Z',
  plus: 'M8 3.5v9M3.5 8h9',
  copy: 'M5.5 5.5v-3h8v8h-3M2.5 5.5h8v8h-8z',
  download: 'M8 2.5v8M4.5 7.5 8 11l3.5-3.5M3 13.5h10',
  print: 'M4.5 6V2.5h7V6M4.5 11.5h-2V6h11v5.5h-2M4.5 9.5h7v4h-7z',
  restart: 'M3 8a5 5 0 1 0 1.6-3.7M3 2.5v2.8h2.8',
  info: 'M8 7.2v4M8 4.6v.1M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z',
  star: 'M8 2.2l1.8 3.6 4 .6-2.9 2.8.7 4L8 11.3l-3.6 1.9.7-4L2.2 6.4l4-.6z',
  up: 'M8 12.5v-9M4.5 7 8 3.5 11.5 7',
  down: 'M8 3.5v9M4.5 9 8 12.5 11.5 9',
  trash: 'M3 4.5h10M6.5 4.5v-2h3v2M4.5 4.5l.5 9h6l.5-9M6.8 7.2v3.6M9.2 7.2v3.6',
  wand: 'M2.5 13.5 9.5 6.5M11 2.5v2M10 3.5h2M13 7v2M12 8h2M5.5 2.5v1.6M4.7 3.3h1.6',
  text: 'M3 4h10M3 8h10M3 12h6',
  table: 'M2.5 3.5h11v9h-11zM2.5 6.5h11M6.5 6.5v6',
  send: 'M13.5 2.5 7 9M13.5 2.5 9.5 13.5 7 9 2.5 6.5z',
};

const CIRCLE = 'M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z';

/** Icons for choices (`icon` of a choice in the sidecar). */
const CHOICE_ICONS: Record<string, string> = {
  // people and places
  person: 'M8 8a2.75 2.75 0 1 0 0-5.5A2.75 2.75 0 0 0 8 8ZM2.5 14c.6-2.9 2.8-4.5 5.5-4.5s4.9 1.6 5.5 4.5',
  team: 'M6 7.5a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5ZM1.5 13.5c.5-2.4 2.3-3.8 4.5-3.8s4 1.4 4.5 3.8M10.5 3.2a2.2 2.2 0 0 1 0 4.2M12 9.9c1.3.5 2.2 1.7 2.5 3.6',
  'id-card': 'M1.5 3.5h13v9h-13zM5.5 8.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM3 10.5c.4-1 1.3-1.5 2.5-1.5s2.1.5 2.5 1.5M9.5 6.5h3M9.5 9h3',
  building: 'M3 14V2.5h6.5V14M9.5 6h3.5v8M1.5 14h13M5 5h2M5 7.5h2M5 10h2M11 8.5h.5M11 11h.5',
  bank: 'M2 6.5 8 3l6 3.5M3 6.5h10M4 7.5v4.5M6.7 7.5v4.5M9.3 7.5v4.5M12 7.5v4.5M2.5 13.5h11',
  home: 'M2.5 7.5 8 3l5.5 4.5M4 6.5v7h3v-3.5h2v3.5h3v-7',
  store: 'M2.5 6 3.5 2.5h9l1 3.5M2.5 6a1.8 1.8 0 0 0 3.6 0 1.9 1.9 0 0 0 3.8 0 1.8 1.8 0 0 0 3.6 0M3.5 8v5.5h9V8M6.5 13.5V10h3v3.5',
  location: 'M8 14.5S3 9.8 3 6.5a5 5 0 0 1 10 0c0 3.3-5 8-5 8ZM8 8.2a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4Z',
  globe: `${CIRCLE}M2 8h12M8 2c1.8 1.6 2.6 3.6 2.6 6S9.8 12.4 8 14M8 2C6.2 3.6 5.4 5.6 5.4 8S6.2 12.4 8 14`,
  // money and payments
  card: 'M1.5 4h13v8h-13zM1.5 6.8h13M4 9.8h3',
  contactless: 'M5 5.5a4 4 0 0 1 0 5M7.5 4a6.2 6.2 0 0 1 0 8M10 2.5a8.5 8.5 0 0 1 0 11',
  banknote: 'M1.5 4.5h13v7h-13zM8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM4 6.5v.1M12 9.4v.1',
  coins: 'M6 10a4 4 0 1 1 0-8 4 4 0 0 1 0 8ZM10 6a4 4 0 1 1-4 4',
  transfer: 'M2.5 5.5h10M10 3l2.5 2.5L10 8M13.5 10.5h-10M6 8l-2.5 2.5L6 13',
  receipt: 'M3.5 1.5h9v13l-1.5-1-1.5 1-1.5-1-1.5 1-1.5-1-1.5 1zM5.5 5h5M5.5 7.5h5M5.5 10h3',
  percent: 'M12.5 3.5l-9 9M4.5 6a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM11.5 13a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z',
  tag: 'M2 2h5.5l6.5 6.5-5.5 5.5L2 7.5zM5 5h.1',
  chart: 'M2.5 2.5v11h11M5.5 11V8M8.5 11V5M11.5 11V7',
  'trend-up': 'M2 11.5 6 7.5l2.5 2.5L14 4.5M10.5 4.5H14V8',
  'trend-down': 'M2 4.5 6 8.5l2.5-2.5L14 11.5M10.5 11.5H14V8',
  // devices and channels
  phone: 'M4.5 1.5h7v13h-7zM7 12h2',
  laptop: 'M3 3.5h10v7H3zM1.5 12.5h13',
  kiosk: 'M4 1.5h8v8H4zM6 4h4M6 6.5h2.5M5.5 9.5 5 14.5h6l-.5-5',
  mail: 'M1.5 3.5h13v9h-13zM1.5 4l6.5 5 6.5-5',
  chat: 'M2 3h12v8H6.5L3.5 13.5V11H2z',
  link: 'M6.5 9.5l3-3M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 0 1 4.5 9l1-1',
  cloud: 'M4.5 12.5h7a3 3 0 0 0 .4-6 4 4 0 0 0-7.7.9 2.6 2.6 0 0 0 .3 5.1Z',
  database: 'M2.5 3.5c0-1.1 2.5-2 5.5-2s5.5.9 5.5 2-2.5 2-5.5 2-5.5-.9-5.5-2ZM2.5 3.5v9c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2v-9M2.5 8c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2',
  robot: 'M4 5.5h8v7H4zM8 5.5V3M8 2.4v.1M6.2 8.5v.1M9.8 8.5v.1M6.5 10.5h3M2.5 8v2M13.5 8v2',
  upload: 'M8 11V2.5M4.5 6 8 2.5 11.5 6M3 13.5h10',
  // security and checks
  lock: 'M4 7h8v6.5H4zM5.5 7V5a2.5 2.5 0 0 1 5 0v2M8 9.5V11',
  unlock: 'M4 7h8v6.5H4zM5.5 7V5a2.5 2.5 0 0 1 4.8-1M8 9.5V11',
  shield: 'M8 1.8 13 3.5v4c0 3.2-2.1 5.5-5 6.7-2.9-1.2-5-3.5-5-6.7v-4z',
  'shield-check': 'M8 1.8 13 3.5v4c0 3.2-2.1 5.5-5 6.7-2.9-1.2-5-3.5-5-6.7v-4zM5.8 8l1.5 1.5 3-3',
  key: 'M10 9.5a3.5 3.5 0 1 0-3.2-2.1L2 12.2V14h2v-1.5h1.5V11h1.4l1.2-1.2c.6.5 1.2.7 1.9.7ZM10.5 5.5v.1',
  eye: 'M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8ZM8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  search: 'M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM10.3 10.3l3.2 3.2',
  scale: 'M8 2v12M4.5 14h7M3 4.5h10M3 4.5 1.5 9a1.5 1.5 0 0 0 3 0L3 4.5M13 4.5 11.5 9a1.5 1.5 0 0 0 3 0L13 4.5',
  clipboard: 'M5.5 2h5v2h-5zM5.5 3H3.5v11.5h9V3h-2M5.5 8.5l1.3 1.3L9.5 7M5.5 12h5',
  'check-circle': `${CIRCLE}M5.2 8.2l2 2 3.6-4`,
  'cross-circle': `${CIRCLE}M5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4`,
  'question-circle': `${CIRCLE}M6.2 6.4a1.9 1.9 0 1 1 2.8 1.6c-.6.4-1 .7-1 1.5M8 11.4v.1`,
  alert: `${CIRCLE}M8 4.8v4M8 11.2v.1`,
  warning: 'M8 2 14.5 13.5h-13zM8 6.5v3M8 11.5v.1',
  ban: `${CIRCLE}M3.8 3.8l8.4 8.4`,
  flag: 'M3.5 14V2.5M3.5 3h8.5l-1.8 3 1.8 3H3.5',
  // things and time
  document: 'M4 1.5h5l3 3v10H4zM9 1.5v3h3M6 8h4M6 10.5h4',
  folder: 'M1.5 4v9h13V5.5H7.5L6 3.5H2a.5.5 0 0 0-.5.5Z',
  calendar: 'M2.5 3.5h11v10h-11zM2.5 6.5h11M5 2v3M11 2v3',
  lightning: 'M9 1.5 3.5 9H8l-1 5.5L12.5 7H8z',
  truck: 'M1.5 3.5h8v7h-8zM9.5 6h3l2 2.5v2h-5M5.75 12a1.25 1.25 0 1 1-2.5 0 1.25 1.25 0 0 1 2.5 0ZM12.75 12a1.25 1.25 0 1 1-2.5 0 1.25 1.25 0 0 1 2.5 0Z',
  car: 'M2.5 10.5V8l1.5-3.5h8L13.5 8v2.5zM3 10.5v2h2v-2M11 10.5v2h2v-2M2.5 8h11M5 9.2v.1M11 9.2v.1',
  heart: 'M8 13.5S2 10 2 5.8A3 3 0 0 1 8 4.5a3 3 0 0 1 6 1.3C14 10 8 13.5 8 13.5Z',
  leaf: 'M3 13c0-6 4-9.5 10.5-10C13 9.5 9.5 13.5 3.5 13.5M3 13l5.5-5.5',
  sliders: 'M2.5 4.5h11M2.5 8h11M2.5 11.5h11M5 3v3M10.5 6.5v3M7 10v3',
};

/** Every icon: the names of the wizard and of the choices. */
export const ICONS: Record<string, string> = { ...UI_ICONS, ...CHOICE_ICONS };

/** The names that a sidecar can give in `icon`, in a good order for completion: the choice icons first. */
export const ICON_NAMES: string[] = [...Object.keys(CHOICE_ICONS), ...Object.keys(UI_ICONS).filter((n) => !(n in CHOICE_ICONS))];

export const isIconName = (name: unknown): name is string => typeof name === 'string' && Object.prototype.hasOwnProperty.call(ICONS, name);
