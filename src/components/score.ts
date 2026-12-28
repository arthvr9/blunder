import type { Score } from '@/types';

const oneDecimal = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** Chance das brancas, de 0 a 100. */
export function winPercent(score: Score): number {
  if (score.type === 'mate') return score.winner === 'w' ? 100 : 0;
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * score.value)) - 1);
}

/** "+1,3", "−0,4", "0,0", "M3", "−M3" (mate das pretas) e "Mate" quando já é mate. */
export function formatScore(score: Score): string {
  if (score.type === 'mate') {
    if (score.moves === 0) return 'Mate';
    return `${score.winner === 'b' ? '−' : ''}M${Math.abs(score.moves)}`;
  }
  const text = oneDecimal.format(Math.abs(score.value) / 100);
  if (text === '0,0') return text;
  return `${score.value > 0 ? '+' : '−'}${text}`;
}

/** Leitura em palavras, para quem não conhece a escala: "brancas muito melhor". */
export function describeScore(score: Score): string {
  if (score.type === 'mate') {
    const side = score.winner === 'w' ? 'brancas' : 'pretas';
    return score.moves === 0
      ? `${side} deram mate`
      : `${side} dão mate em ${Math.abs(score.moves)}`;
  }
  const lead = Math.abs(score.value);
  if (lead < 50) return 'jogo equilibrado';
  const side = score.value > 0 ? 'brancas' : 'pretas';
  if (lead < 150) return `${side} um pouco melhor`;
  if (lead < 300) return `${side} melhor`;
  if (lead < 700) return `${side} muito melhor`;
  return `${side} quase ganhando`;
}
