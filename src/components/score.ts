import { getLang, t } from '@/i18n';
import type { Color, Score } from '@/types';

/** Chance das brancas, de 0 a 100. */
export function winPercent(score: Score): number {
  if (score.type === 'mate') return score.winner === 'w' ? 100 : 0;
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * score.value)) - 1);
}

/** "+1,3" ("+1.3" em inglês), "0,0", "M3", "−M3" (mate das pretas) e "Mate" quando já é mate. */
export function formatScore(score: Score): string {
  if (score.type === 'mate') {
    if (score.moves === 0) return 'Mate';
    return `${score.winner === 'b' ? '−' : ''}M${Math.abs(score.moves)}`;
  }
  const tenths = Math.round(Math.abs(score.value) / 10);
  // Sem Intl: criar um formatador por lance custava metade do quadro ao segurar a seta.
  const text = (tenths / 10).toFixed(1).replace('.', getLang() === 'pt' ? ',' : '.');
  if (tenths === 0) return text;
  return `${score.value > 0 ? '+' : '−'}${text}`;
}

export const sideName = (color: Color): string =>
  color === 'w' ? t('brancas', 'white') : t('pretas', 'black');

/** Leitura em palavras, para quem não conhece a escala: "brancas muito melhor". */
export function describeScore(score: Score): string {
  if (score.type === 'mate') {
    const side = sideName(score.winner);
    const moves = Math.abs(score.moves);
    return moves === 0
      ? t(`${side} deram mate`, `${side} delivered mate`)
      : t(`${side} dão mate em ${moves}`, `${side} has mate in ${moves}`);
  }
  const lead = Math.abs(score.value);
  if (lead < 50) return t('jogo equilibrado', 'about even');
  const side = sideName(score.value > 0 ? 'w' : 'b');
  if (lead < 150) return t(`${side} um pouco melhor`, `${side} is a bit better`);
  if (lead < 300) return t(`${side} melhor`, `${side} is better`);
  if (lead < 700) return t(`${side} muito melhor`, `${side} is way ahead`);
  return t(`${side} ganhando`, `${side} is winning`);
}
