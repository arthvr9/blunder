import { useState } from 'react';
import { defaultPieces } from 'react-chessboard';
import { Link, Outlet, ScrollRestoration, useLocation } from 'react-router-dom';

import { setSoundsOn, soundsOn } from './sound';

const LINKS = [
  { to: '/', label: 'Partidas', piece: 'K' },
  { to: '/coach', label: 'Coach', piece: 'N' },
  { to: '/treino', label: 'Treino', piece: 'P' },
];

const LEGAL = [
  { label: 'Termos de uso', path: '/blob/main/docs/termos.md' },
  { label: 'Privacidade', path: '/blob/main/docs/privacidade.md' },
  { label: 'Código-fonte', path: '' },
];

export function AppShell() {
  const { pathname } = useLocation();
  const [sounds, setSounds] = useState(soundsOn);
  // A análise de uma partida pertence a Partidas.
  const current = LINKS.find(({ to }) => to !== '/' && pathname.startsWith(to)) ?? LINKS[0];

  return (
    <div className="min-h-dvh pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0 md:pl-24">
      <a
        href="#conteudo"
        className="fixed top-2 left-2 z-50 -translate-y-20 rounded-md bg-ivory px-4 py-2 font-semibold text-ebony focus:translate-y-0"
      >
        Pular para o conteúdo
      </a>
      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-30 flex bg-sunken pb-[env(safe-area-inset-bottom)] md:inset-y-0 md:right-auto md:w-24 md:flex-col md:pb-0"
      >
        {LINKS.map((link) => {
          const active = link === current;
          return (
            <Link
              key={link.to}
              to={link.to}
              aria-current={active ? 'page' : undefined}
              className="grid h-16 flex-1 content-center justify-items-center text-sm font-semibold text-muted -outline-offset-4 hover:bg-raised hover:text-ink aria-[current]:bg-ivory aria-[current]:text-ebony md:h-24 md:flex-none"
            >
              <span aria-hidden className="size-8 md:size-12">
                {defaultPieces[`${active ? 'b' : 'w'}${link.piece}`]?.()}
              </span>
              {link.label}
            </Link>
          );
        })}
        <button
          type="button"
          aria-pressed={sounds}
          onClick={() => {
            setSoundsOn(!sounds);
            setSounds(!sounds);
          }}
          className="grid h-16 flex-1 content-center justify-items-center text-sm font-semibold text-muted -outline-offset-4 hover:bg-raised hover:text-ink md:mt-auto md:h-24 md:flex-none"
        >
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            className="size-8 fill-none stroke-current stroke-2 p-1 [stroke-linecap:round] [stroke-linejoin:round]"
          >
            <path d="M4 9v6h4l5 4V5L8 9Z" className="fill-current" />
            <path d={sounds ? 'M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11' : 'm17 9.5 5 5m0-5-5 5'} />
          </svg>
          Sons
        </button>
      </nav>
      <main id="conteudo" tabIndex={-1} className="mx-auto max-w-[100rem] p-4 outline-none md:p-6">
        <Outlet />
      </main>
      <footer className="mx-auto flex max-w-[100rem] flex-wrap gap-x-6 px-4 pt-6 pb-4 text-sm text-muted md:px-6">
        {LEGAL.map(({ label, path }) => (
          <a
            key={label}
            href={`https://github.com/arthvr9/blunder${path}`}
            target="_blank"
            rel="noreferrer"
            className="py-1 underline underline-offset-4 hover:text-ink"
          >
            {label}
          </a>
        ))}
      </footer>
      <ScrollRestoration />
    </div>
  );
}
