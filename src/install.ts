// Uso sem internet e instalação no aparelho. O service worker nasce no build: ver scripts/sw.js.
import { useSyncExternalStore } from 'react';

/** Só o Chromium tem; nos outros a instalação fica no menu do navegador. */
type InstallPrompt = Event & { prompt: () => Promise<unknown> };

let prompt: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const setPrompt = (next: InstallPrompt | null) => {
  prompt = next;
  listeners.forEach((listener) => listener());
};

addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault(); // o convite do navegador cobre a tela; o nosso fica no rodapé
  setPrompt(event as InstallPrompt);
});
addEventListener('appinstalled', () => setPrompt(null));

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // Depois do load, para não disputar rede com a primeira tela.
  addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error: unknown) => console.warn(error));
  });
}

/** Função que oferece a instalação, ou null quando o navegador não deixa. */
export function useInstall(): (() => void) | null {
  const ready = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => prompt,
  );
  return (
    ready &&
    (() => {
      setPrompt(null); // cada convite só serve uma vez
      void ready.prompt();
    })
  );
}
