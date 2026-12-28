import { AppError, both, type Localized } from '@/i18n';
import type { Color, EngineLine } from '@/types';

export type SearchRequest = {
  fen: string;
  go: string; // "depth 14", "movetime 400"
  maxNodes?: number; // teto por nós, e não por tempo: o resultado não depende da carga da máquina
  multiPv: number;
  elo: number | null; // null = força total
};
export type SearchResult = { depth: number; lines: EngineLine[]; bestMove: string };

const LOAD_TIMEOUT_MS = 15_000;
const LOAD_FAILURE = both('O Stockfish não carregou.', 'Stockfish did not load.');
const SILENCE_TIMEOUT_MS = 30_000;
const STOP_TIMEOUT_MS = 5_000;

export const abortError = () => new DOMException('Análise cancelada.', 'AbortError');

export type InfoLine = { depth: number; multiPv: number; nodes: number; line: EngineLine };

/** Lê uma linha `info` do UCI, convertendo o score para o ponto de vista das brancas. */
export function parseInfo(
  text: string,
  turn: Color,
): InfoLine | null {
  // Scores com lowerbound/upperbound são provisórios: a engine reemite o valor exato depois.
  if (!text.startsWith('info ') || / (lower|upper)bound /.test(text)) return null;
  const score = / score (cp|mate) (-?\d+)/.exec(text);
  const pv = / pv (.+)$/.exec(text)?.[1];
  if (!score || !pv) return null;
  const value = Number(score[2]);
  const other = turn === 'w' ? 'b' : 'w';
  return {
    depth: Number(/ depth (\d+)/.exec(text)?.[1] ?? 0),
    multiPv: Number(/ multipv (\d+)/.exec(text)?.[1] ?? 1),
    nodes: Number(/ nodes (\d+)/.exec(text)?.[1] ?? 0),
    line: {
      score:
        score[1] === 'mate'
          ? { type: 'mate', moves: Math.abs(value), winner: value > 0 ? turn : other }
          : { type: 'cp', value: turn === 'w' || value === 0 ? value : -value },
      pv: pv.trim().split(/\s+/),
    },
  };
}

/**
 * Guarda só a última iteração completa. Interrompida pelo teto ou por `stop`, a engine ainda emite
 * um bloco com a profundidade nova e scores velhos ou parciais: esse bloco não conta.
 */
export class Iterations {
  complete: { depth: number; lines: EngineLine[] } | null = null;
  private block: InfoLine[] = [];

  constructor(private readonly maxNodes = Infinity) {}

  add(info: InfoLine) {
    if (info.multiPv === 1) this.close();
    this.block.push(info);
  }

  /** O bloco vale se traz todas as linhas, na mesma profundidade, antes do teto. */
  close() {
    const [first] = this.block;
    const whole = this.block.every(
      (info, i) => info.multiPv === i + 1 && info.depth === first?.depth && info.nodes < this.maxNodes,
    );
    if (first && whole && this.block.length >= (this.complete?.lines.length ?? 0)) {
      this.complete = { depth: first.depth, lines: this.block.map(({ line }) => line) };
    }
    this.block = [];
  }
}

/** Um Stockfish num Web Worker. Uma busca por vez: quem serializa é o Pool. */
export class Engine {
  failure: Error | null = null;
  private loaded = false;
  private worker: Worker;
  private ready: Promise<void>;
  private onLine: (line: string) => void = () => {};
  private onFailure: (error: Error) => void = () => {};

  constructor() {
    // O script procura o wasm no próprio caminho, trocando .js por .wasm.
    this.worker = new Worker('/engine/stockfish.js');
    this.worker.onmessage = (event: MessageEvent<unknown>) => {
      if (typeof event.data === 'string') this.onLine(event.data);
    };
    this.worker.onerror = (event) => {
      event.preventDefault();
      this.fail(this.loaded ? both('O Stockfish parou de funcionar.', 'Stockfish stopped working.') : LOAD_FAILURE);
    };
    this.ready = new Promise((resolve, reject) => {
      // Falha ao baixar o wasm não dispara `onerror` (vira rejeição dentro do worker): só o prazo a revela.
      const timer = setTimeout(() => this.fail(LOAD_FAILURE), LOAD_TIMEOUT_MS);
      this.onFailure = (error) => {
        clearTimeout(timer);
        reject(error);
      };
      this.onLine = (line) => {
        if (line !== 'uciok') return;
        clearTimeout(timer);
        this.loaded = true;
        resolve();
      };
    });
    this.worker.postMessage('uci');
  }

  private fail({ pt, en }: Localized) {
    if (this.failure) return;
    this.failure = new AppError(both(`${pt} Recarregue a página e tente de novo.`, `${en} Reload the page and try again.`));
    this.worker.terminate();
    this.onFailure(this.failure);
  }

  /** Só termina depois do `bestmove`, mesmo cancelada: assim nada vaza para a busca seguinte. */
  async search(request: SearchRequest, signal?: AbortSignal): Promise<SearchResult> {
    await this.ready;
    if (this.failure) throw this.failure;
    if (signal?.aborted) throw abortError();

    const turn: Color = request.fen.split(' ')[1] === 'b' ? 'b' : 'w';
    const iterations = new Iterations(request.maxNodes);
    let interrupted = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => this.worker.postMessage('stop');

    try {
      return await new Promise<SearchResult>((resolve, reject) => {
        const watch = () => {
          clearTimeout(timer);
          if (interrupted) return;
          timer = setTimeout(() => {
            // Demorou demais: fecha o que já estava completo, pede para parar e aproveita.
            iterations.close();
            interrupted = true;
            stop();
            timer = setTimeout(() => this.fail(both('O Stockfish parou de responder.', 'Stockfish stopped responding.')), STOP_TIMEOUT_MS);
          }, SILENCE_TIMEOUT_MS);
        };
        this.onFailure = reject;
        this.onLine = (text) => {
          const bestMove = /^bestmove (\S+)/.exec(text)?.[1];
          if (!bestMove) {
            if (interrupted) return;
            watch();
            const info = parseInfo(text, turn);
            if (info) iterations.add(info);
            return;
          }
          if (!interrupted) iterations.close();
          if (signal?.aborted) reject(abortError());
          else if (bestMove === '(none)' || !iterations.complete) {
            reject(
              new AppError(both('O Stockfish não conseguiu avaliar esta posição.', 'Stockfish could not evaluate this position.')),
            );
          } else resolve({ ...iterations.complete, bestMove });
        };
        signal?.addEventListener('abort', stop);
        watch();
        // Hash limpo: a mesma posição dá sempre o mesmo resultado, na dica, no julgamento e na partida.
        this.worker.postMessage('ucinewgame');
        // Todas as opções em toda busca: a análise nunca herda a força limitada do coach.
        const options = {
          MultiPV: request.multiPv,
          UCI_LimitStrength: request.elo !== null,
          UCI_Elo: request.elo ?? 1320,
        };
        for (const [name, value] of Object.entries(options)) {
          this.worker.postMessage(`setoption name ${name} value ${value}`);
        }
        this.worker.postMessage(`position fen ${request.fen}`);
        this.worker.postMessage(`go ${request.go}${request.maxNodes ? ` nodes ${request.maxNodes}` : ''}`);
      });
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      this.onLine = () => {};
      this.onFailure = () => {};
    }
  }
}
