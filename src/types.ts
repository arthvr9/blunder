// Contratos compartilhados. Mudanças aqui passam pelo tech lead.
import type { Localized } from './i18n';

export type Color = 'w' | 'b';

/** Sempre do ponto de vista das BRANCAS. Mate: `moves` até o mate (0 = já é mate) e quem vence. */
export type Score = { type: 'cp'; value: number } | { type: 'mate'; moves: number; winner: Color };

export type EngineLine = { score: Score; pv: string[] }; // pv em UCI ("e2e4", "e7e8q")

/** `lines` ordenadas da melhor para a pior para quem joga; vazia em posição terminal. */
export type PositionEval = { fen: string; depth: number; score: Score; lines: EngineLine[] };

export type Player = { username: string; rating: number | null };
export type TimeClass = 'bullet' | 'blitz' | 'rapid' | 'daily';

export type Game = {
  id: string; // estável e seguro para URL
  url: string | null;
  pgn: string;
  white: Player;
  black: Player;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  termination: Localized | null;
  timeClass: TimeClass | null;
  timeControl: string | null;
  endTime: number; // epoch em ms
  opening: string | null;
  eco: string | null;
};

/**
 * Da melhor para a pior:
 * - brilliant (!!): sacrifício correto, que não era óbvio nem desnecessário
 * - great (!): o único lance bom da posição, e difícil o bastante para merecer destaque
 * - tricky (!?): lance bom que arma uma cilada: a resposta que parece natural perde bastante
 * - best: a primeira escolha da engine, ou equivalente
 * - good: perde muito pouco
 * - book: lance de teoria de abertura
 * - inaccuracy (?!), mistake (?), blunder (??): perda crescente de chance de vitória
 * - miss: o adversário errou e o lance deixou a chance passar, sem piorar a própria posição
 */
export type MoveQuality =
  | 'brilliant'
  | 'great'
  | 'tricky'
  | 'best'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

/** Erros que contam nas dicas, no gráfico, no "próximo erro" e no treino. */
export const isError = (quality: MoveQuality): boolean =>
  quality === 'mistake' || quality === 'miss' || quality === 'blunder';

/** O que deu errado no lance, para juntar erros parecidos de partidas diferentes. */
export type Motif =
  | 'stalemate'
  | 'threwDraw'
  | 'allowedMate'
  | 'missedMate'
  | 'hanging'
  | 'allowedFork'
  | 'lostMaterial'
  | 'missedMaterial'
  | 'missedAttack'
  | 'missedChance'
  | 'exposedKing'
  | 'castling'
  | 'development'
  | 'other';

export type Alternative = { san: string; uci: string; score: Score; pvSan: string[] };

export type MoveReview = {
  ply: number; // índice 1-based do lance na partida (moves[ply - 1])
  color: Color;
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  scoreBefore: Score;
  scoreAfter: Score;
  winBefore: number; // 0–100, ponto de vista de quem jogou
  winAfter: number; // 0–100, ponto de vista de quem jogou
  accuracy: number; // 0–100
  quality: MoveQuality;
  alternatives: Alternative[]; // melhores opções da engine; [0] é o melhor lance
  comment: Localized; // o que o lance fez ou perdeu
  tip: Localized | null; // dica prática quando houve erro
  motif: Motif | null;
  clockSeconds: number | null;
};

/** Trecho contíguo em que um lado esteve melhor. Plies inclusivos. */
export type AdvantageSpan = { from: number; to: number; side: Color | 'equal' };

/** Força com que alguém jogou ESTA partida, estimada só pelos lances. A faixa é o erro típico. */
export type RatingEstimate = { value: number; low: number; high: number };

/** Muda quando classificação ou textos mudam: análises de outra versão são descartadas e refeitas. */
export const REVIEW_VERSION = 3;

export type GameReview = {
  version: number;
  gameId: string;
  depth: number;
  analyzedAt: number;
  initialFen: string;
  initialScore: Score;
  moves: MoveReview[];
  accuracy: Record<Color, number>;
  rating: Record<Color, RatingEstimate | null>; // null: partida curta demais para estimar
  counts: Record<Color, Record<MoveQuality, number>>;
  spans: AdvantageSpan[];
  turningPoints: number[]; // plies com as maiores viradas, em ordem cronológica
  summary: Localized;
  tips: Record<Color, Localized[]>; // dicas de melhoria da partida inteira
};

/** Erro do próprio usuário transformado em exercício. */
export type Exercise = {
  id: string; // `${gameId}:${ply}`
  gameId: string;
  opponent: string;
  endTime: number;
  move: MoveReview;
};
export type ExerciseProgress = { attempts: number; solvedAt: number | null };

export type Settings = { username: string | null; depth: number };
