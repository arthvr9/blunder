import type { ReactNode } from 'react';

type GameTableProps = {
  /** Barra de avaliação, à esquerda do tabuleiro. */
  bar?: ReactNode;
  board: ReactNode;
  top: ReactNode;
  bottom: ReactNode;
  /** Conteúdo da planilha. */
  children: ReactNode;
  /** Faixa de controles embaixo; no celular, fica presa ao pé da tela. */
  controls?: ReactNode;
};

/** A mesma mesa da Análise: jogadores e tabuleiro, planilha ao lado e controles embaixo. */
export function GameTable({ bar, board, top, bottom, children, controls }: GameTableProps) {
  const inset = bar ? 'pl-11.5' : 'pl-4';
  return (
    <div className="grid gap-3 lg:h-[calc(100dvh-4.25rem)] lg:min-h-[34rem] lg:grid-cols-[auto_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)_auto] lg:gap-x-5">
      <div
        className={`min-w-0 [--board-room:20rem] lg:[--board-room:13rem] ${bar ? 'lg:w-[min(51vw,100vw-33.5rem,100dvh-10.125rem)]' : 'lg:w-[min(51vw,100vw-33.5rem,100dvh-12rem)]'}`}
      >
        <div className={inset}>{top}</div>
        {bar ? (
          <div className="board-stage">
            {bar}
            {board}
          </div>
        ) : (
          board
        )}
        <div className={inset}>{bottom}</div>
      </div>
      <div className="sheet grid min-h-0">{children}</div>
      {controls && (
        <div className="z-30 bg-ground max-lg:sticky max-lg:bottom-0 max-lg:-mx-1 max-lg:px-1 max-lg:py-2 lg:col-span-2">
          {controls}
        </div>
      )}
    </div>
  );
}
