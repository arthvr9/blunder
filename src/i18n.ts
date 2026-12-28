// Dois idiomas, com os dois textos lado a lado no código: t('Partidas', 'Games').
// O TypeScript cobra os dois, e não há arquivo de chaves para manter em dia.
import { useSyncExternalStore } from 'react';

export type Lang = 'pt' | 'en';
/** Texto guardado nos dois idiomas, para trocar sem refazer a análise. */
export type Localized = Record<Lang, string>;

const KEY = 'idioma';
const listeners = new Set<() => void>();

function initial(): Lang {
  if (typeof localStorage === 'undefined') return 'pt'; // servidor e testes em Node
  const saved = localStorage.getItem(KEY);
  if (saved === 'pt' || saved === 'en') return saved;
  return navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en';
}

let lang: Lang = initial();
const applyToPage = () => {
  if (typeof document !== 'undefined') document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en';
};
applyToPage();

export const getLang = (): Lang => lang;
/** Para Intl.DateTimeFormat e Intl.NumberFormat. */
export const getLocale = (): string => (lang === 'pt' ? 'pt-BR' : 'en-US');

export function setLang(next: Lang) {
  lang = next;
  localStorage.setItem(KEY, next);
  applyToPage();
  listeners.forEach((listener) => listener());
}

export const both = (pt: string, en: string): Localized => ({ pt, en });

export function t(text: Localized): string;
export function t(pt: string, en: string): string;
export function t(first: Localized | string, en?: string): string {
  if (typeof first !== 'string') return first[lang];
  return lang === 'pt' ? first : (en ?? first);
}

/** Todo componente que mostra texto chama isto: é o que o faz redesenhar na troca de idioma. */
export function useLang(): Lang {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    getLang,
    getLang,
  );
}

/** Erro com mensagem pronta para a tela, nos dois idiomas. */
export class AppError extends Error {
  constructor(readonly text: Localized) {
    super(text.pt);
  }
}

export const errorText = (error: unknown): Localized =>
  error instanceof AppError
    ? error.text
    : both('Algo deu errado. Tente de novo.', 'Something went wrong. Try again.');
