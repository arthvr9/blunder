import { useState } from 'react';
import { Link, Outlet, ScrollRestoration, useLocation } from 'react-router-dom';

import { setLang, t, useLang } from '@/i18n';
import { useInstall } from '@/install';

import { setSoundsOn, soundsOn } from './sound';

export function AppShell() {
  const lang = useLang();
  const install = useInstall();
  const { pathname } = useLocation();
  const [sounds, setSounds] = useState(soundsOn);
  const links = [
    { to: '/', label: t('Partidas', 'Games') },
    { to: '/coach', label: 'Coach' },
    { to: '/treino', label: t('Treino', 'Practice') },
    // No celular não cabe na barra: fica no topo de Partidas e no rodapé.
    { to: '/progresso', label: t('Progresso', 'Progress'), wide: true },
  ];
  const onAppearance = pathname.startsWith('/aparencia');
  // A análise de uma partida pertence a Partidas.
  const current =
    links.find(({ to }) => to !== '/' && pathname.startsWith(to)) ??
    (onAppearance ? undefined : links[0]);
  const legal = [
    { label: t('Termos de uso', 'Terms'), path: `/blob/main/docs/termos.md${t('', '#terms-of-service')}` },
    { label: t('Privacidade', 'Privacy'), path: `/blob/main/docs/privacidade.md${t('', '#privacy-policy')}` },
    { label: t('Código-fonte', 'Source code'), path: '' },
  ];
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#conteudo"
        className="fixed top-1 left-2 z-50 -translate-y-20 rounded-md bg-ivory px-4 py-2 font-semibold text-ebony focus:translate-y-0"
      >
        {t('Pular para o conteúdo', 'Skip to content')}
      </a>
      <header className="flex h-12 items-stretch gap-1 px-2 sm:gap-6 sm:px-4">
        <Link
          to="/"
          viewTransition
          aria-label="Blunder"
          className="flex items-center gap-1 rounded-md px-1 text-lg font-bold -outline-offset-4"
        >
          <img src="/logo.svg" alt="" className="size-9 shrink-0" />
          <span className="notation max-sm:hidden">blunder</span>
        </Link>
        <nav aria-label={t('Principal', 'Main')} className="flex sm:gap-2">
          {links.map((link) => {
            const active = link === current;
            return (
              <Link
                key={link.to}
                to={link.to}
                viewTransition
                aria-current={active ? 'page' : undefined}
                className={`relative flex items-center rounded-md px-2 font-semibold sm:px-2.5 text-muted -outline-offset-4 hover:text-ink aria-[current]:text-ink ${link.wide ? 'max-sm:hidden' : ''}`}
              >
                {link.label}
                {/* Com nome de transição, o traço desliza de uma aba para a outra. */}
                {active && (
                  <span
                    aria-hidden
                    className="absolute inset-x-2 bottom-0 sm:inset-x-2.5 h-[3px] bg-ink [view-transition-name:aba]"
                  />
                )}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center">
          <Link
            to="/aparencia"
            viewTransition
            aria-label={t('Aparência', 'Appearance')}
            title={t('Aparência', 'Appearance')}
            aria-current={onAppearance ? 'page' : undefined}
            className="grid size-11 place-items-center rounded-md text-muted -outline-offset-4 hover:text-ink aria-[current]:text-ink max-[24rem]:hidden"
          >
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="size-5 fill-none stroke-current stroke-2 [stroke-linejoin:round]"
            >
              <path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.6-2.200C13 17 14 15.5 16 15.500h2.500c1.5 0 2.5-1.2 2.5-3C21 7 17 3 12 3Z" />
              <path d="M7.5 12h.01M10 7.800h.01M15 7.800h.01" className="stroke-[2.5] [stroke-linecap:round]" />
            </svg>
          </Link>
          <button
            type="button"
            aria-pressed={sounds}
            aria-label={t('Sons', 'Sounds')}
            title={sounds ? t('Desligar sons', 'Mute') : t('Ligar sons', 'Unmute')}
            onClick={() => {
              setSoundsOn(!sounds);
              setSounds(!sounds);
            }}
            className="grid size-11 place-items-center rounded-md text-muted -outline-offset-4 hover:text-ink aria-pressed:text-ink"
          >
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="size-5 fill-none stroke-current stroke-2 [stroke-linecap:square]"
            >
              <path d="M4 9v6h4l5 4V5L8 9Z" className="fill-current" />
              <path d={sounds ? 'M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11' : 'm17 9.5 5 5m0-5-5 5'} />
            </svg>
          </button>
          <div role="group" aria-label={t('Idioma', 'Language')} className="flex">
            {(['pt', 'en'] as const).map((option) => (
              <button
                key={option}
                type="button"
                lang={option}
                aria-label={option === 'pt' ? 'Português' : 'English'}
                aria-pressed={option === lang}
                onClick={() => setLang(option)}
                className="min-h-11 min-w-9 rounded-md text-sm font-semibold text-muted -outline-offset-4 hover:text-ink aria-pressed:text-ink aria-pressed:underline aria-pressed:decoration-2 aria-pressed:underline-offset-4 max-sm:min-w-11 max-sm:aria-pressed:hidden"
              >
                {option.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </header>
      <main
        id="conteudo"
        tabIndex={-1}
        className="mx-auto w-full max-w-[100rem] flex-1 px-3 pt-2 outline-none [view-transition-name:pagina] sm:px-4"
      >
        <Outlet />
      </main>
      <footer className="flex flex-wrap gap-x-5 px-3 pt-10 pb-3 text-sm text-muted sm:px-4">
        <Link
          to="/progresso"
          viewTransition
          className="py-1 underline decoration-line underline-offset-4 hover:text-ink sm:hidden"
        >
          {t('Progresso', 'Progress')}
        </Link>
        <Link
          to="/aparencia"
          viewTransition
          className="py-1 underline decoration-line underline-offset-4 hover:text-ink"
        >
          {t('Aparência', 'Appearance')}
        </Link>
        {install && (
          <button
            type="button"
            onClick={install}
            className="py-1 underline decoration-line underline-offset-4 hover:text-ink"
          >
            {t('Instalar no aparelho', 'Install the app')}
          </button>
        )}
        {legal.map(({ label, path }) => (
          <a
            key={path}
            href={`https://github.com/arthvr9/blunder${path}`}
            target="_blank"
            rel="noreferrer"
            className="py-1 underline decoration-line underline-offset-4 hover:text-ink"
          >
            {label}
          </a>
        ))}
      </footer>
      <ScrollRestoration />
    </div>
  );
}
