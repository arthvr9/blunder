// Aparência escolhida por quem usa: peças, tema e CSS próprio. Fica só neste navegador.
import { useSyncExternalStore } from 'react';

import { both, type Localized } from './i18n';

/** `blunder` é desenhado em Piece.tsx; os outros são imagens em public/pecas/<id>. */
export const PIECE_SETS = [
  { id: 'blunder', name: both('Blunder', 'Blunder') },
  { id: 'gatos', name: both('Gatinhos', 'Kittens') },
  { id: 'cburnett', name: both('Clássicas', 'Classic') },
  { id: 'rhosgfx', name: both('Madeira', 'Wooden') },
  { id: 'pixel', name: both('Pixel', 'Pixel') },
  { id: 'kiwen-suwi', name: both('Kiwen suwi', 'Kiwen suwi') },
] as const;

type Theme = {
  id: string;
  name: Localized;
  swatch: [ground: string, sheet: string, light: string, dark: string];
};

/** As cores de cada tema estão em styles/index.css; aqui vai só a amostra. */
export const THEMES = [
  {
    id: 'jacaranda',
    name: both('Jacarandá', 'Rosewood'),
    swatch: ['#2c1b27', '#eadbd0', '#e6d5ca', '#a07388'],
  },
  {
    id: 'torneio',
    name: both('Torneio', 'Tournament'),
    swatch: ['#16261f', '#eeeddf', '#ebe8d0', '#6f8f5f'],
  },
  {
    id: 'meia-noite',
    name: both('Meia-noite', 'Midnight'),
    swatch: ['#141a2c', '#1f2942', '#dbe1ee', '#6a7fae'],
  },
  {
    id: 'novelo',
    name: both('Novelo', 'Yarn'),
    swatch: ['#f7dfe6', '#fff7f8', '#fbe9ec', '#d08aa2'],
  },
] as const satisfies Theme[];

/** Cores que o editor de CSS oferece como ponto de partida. */
const PAGE_COLORS = [
  'ground',
  'raised',
  'sunken',
  'line',
  'edge',
  'ink',
  'muted',
  'focus',
  'danger',
];
const BOARD_COLORS = ['board-light', 'board-dark', 'last', 'ivory', 'cloth'];

type Look = {
  pieces: (typeof PIECE_SETS)[number]['id'];
  theme: (typeof THEMES)[number]['id'];
  css: string;
};
const KEYS = { pieces: 'pecas', theme: 'tema', css: 'css' } as const;

const known = <T extends string>(options: readonly { id: T }[], key: string, fallback: T): T =>
  options.find(({ id }) => id === localStorage.getItem(key))?.id ?? fallback;

let look: Look = {
  pieces: known(PIECE_SETS, KEYS.pieces, 'blunder'),
  theme: known(THEMES, KEYS.theme, 'jacaranda'),
  css: localStorage.getItem(KEYS.css) ?? '',
};
const listeners = new Set<() => void>();
const style = document.head.appendChild(document.createElement('style'));

function applyToPage(css: string) {
  document.documentElement.dataset.theme = look.theme;
  // O CSS do app vive em @layer. Este fica fora, então vence sem precisar de !important.
  style.textContent = css;
  const ground = getComputedStyle(document.documentElement).getPropertyValue('--color-ground');
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta && ground) meta.content = ground;
}
// Saída de emergência para um CSS que esconda a própria tela de aparência: ?css=off
applyToPage(new URLSearchParams(location.search).get('css') === 'off' ? '' : look.css);

export function setLook(patch: Partial<Look>) {
  look = { ...look, ...patch };
  localStorage.setItem(KEYS.pieces, look.pieces);
  localStorage.setItem(KEYS.theme, look.theme);
  localStorage.setItem(KEYS.css, look.css);
  applyToPage(look.css);
  listeners.forEach((listener) => listener());
}

/** false quando há texto, mas o navegador não achou nenhuma regra nele. */
export const cssWorks = (): boolean => !style.textContent?.trim() || !!style.sheet?.cssRules.length;

const block = (selector: string, element: Element, names: string[]): string => {
  const values = getComputedStyle(element);
  const lines = names.map(
    (name) => `  --color-${name}: ${values.getPropertyValue(`--color-${name}`).trim()};`,
  );
  return `${selector} {\n${lines.join('\n')}\n}\n`;
};

/** As cores que estão na tela agora, prontas para editar. */
export const currentColors = (sheet: Element): string =>
  `${block(':root', document.documentElement, [...PAGE_COLORS, ...BOARD_COLORS])}\n${block('.sheet', sheet, PAGE_COLORS)}`;

export const useLook = (): Look =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => look,
  );
