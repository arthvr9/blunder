// Contratos compartilhados. Mudanças aqui passam pelo tech lead.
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
  termination: string | null;
  timeClass: TimeClass | null;
  timeControl: string | null;
  endTime: number; // epoch em ms
  opening: string | null;
  eco: string | null;
};

export type MoveQuality = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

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
  comment: string; // o que o lance fez/perdeu, pt-BR
  tip: string | null; // dica prática quando houve erro
  clockSeconds: number | null;
};

/** Trecho contíguo em que um lado esteve melhor. Plies inclusivos. */
export type AdvantageSpan = { from: number; to: number; side: Color | 'equal' };

export type GameReview = {
  gameId: string;
  depth: number;
  analyzedAt: number;
  initialFen: string;
  initialScore: Score;
  moves: MoveReview[];
  accuracy: Record<Color, number>;
  counts: Record<Color, Record<MoveQuality, number>>;
  spans: AdvantageSpan[];
  turningPoints: number[]; // plies com as maiores viradas, em ordem cronológica
  summary: string;
  tips: Record<Color, string[]>; // dicas de melhoria da partida inteira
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
