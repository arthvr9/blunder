// A imagem de um lance: a mesa em cima e a planilha embaixo, como na tela de análise.
import { cellOf, movePieces } from './boardPieces';

export const IMAGE = { width: 1080, height: 1440 };
const BOARD = IMAGE.width;
const CELL = BOARD / 8;
const PAD = 56;
const COMMENT_LINES = 3;

type ShareImage = {
  fen: string;
  move: { from: string; to: string };
  flipped: boolean;
  /** Cor das casas do lance. */
  tint: string;
  /** Desenhos já na tela, marcados com data-share="wk", "bn"… e "mark". */
  art: HTMLElement;
  /** Elemento dentro de `.sheet`: dá as cores da planilha no tema de quem compartilha. */
  sheet: HTMLElement;
  title: string;
  label: string;
  comment: string;
  players: string;
};

/** Vira imagem um SVG da página, levando junto as cores que o CSS deu a ele. */
async function rasterize(element: Element): Promise<HTMLImageElement> {
  let svg: Element;
  if (element instanceof HTMLImageElement) {
    const text = await (await fetch(element.src)).text();
    svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
  } else {
    svg = element.cloneNode(true) as Element;
    const style = getComputedStyle(element);
    svg.setAttribute('fill', style.fill);
    svg.setAttribute('color', style.color);
    svg.setAttribute('stroke', style.stroke);
    svg.setAttribute('stroke-width', style.strokeWidth);
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  }
  if (svg.hasAttribute('viewBox')) {
    // Sem tamanho próprio, alguns navegadores não desenham o SVG no canvas.
    svg.setAttribute('width', '360');
    svg.setAttribute('height', '360');
  }
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  await image.decode();
  return image;
}

/** Quebra em linhas; o que não couber termina em reticências. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const longer = line ? `${line} ${word}` : word;
    if (ctx.measureText(longer).width <= width) line = longer;
    else {
      lines.push(line);
      line = word;
    }
  }
  lines.push(line);
  if (lines.length <= max) return lines;
  return [...lines.slice(0, max - 1), fit(ctx, `${lines[max - 1] ?? ''} …`, width)];
}

/** Corta um texto de uma linha só. */
function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let short = text.replace(/ ?…$/, '');
  while (short && ctx.measureText(`${short}…`).width > width) short = short.slice(0, -1).trimEnd();
  return `${short}…`;
}

export async function drawShareImage(input: ShareImage): Promise<Blob> {
  const { fen, move, flipped, tint, art, sheet, title, label, comment, players } = input;
  const page = getComputedStyle(document.documentElement);
  const paper = getComputedStyle(sheet);
  const color = (name: string, from = page) => from.getPropertyValue(`--color-${name}`).trim();
  const display = page.getPropertyValue('--font-display').trim();
  const sans = page.getPropertyValue('--font-sans').trim();
  const fonts = {
    title: `700 64px ${display}`,
    label: `600 34px ${sans}`,
    text: `400 36px ${sans}`,
    small: `600 28px ${sans}`,
    brand: `700 34px ${display}`,
  };

  const names = [...art.querySelectorAll('[data-share]')];
  const logo = new Image();
  logo.src = '/logo.svg';
  const [drawings] = await Promise.all([
    Promise.all(
      names.map(async (holder) => {
        const drawing = holder.querySelector('svg, img');
        return [
          holder.getAttribute('data-share') ?? '',
          drawing && (await rasterize(drawing)),
        ] as const;
      }),
    ),
    logo.decode(),
    ...Object.values(fonts).map((font) => document.fonts.load(font, title + comment)),
  ]);
  const images = new Map(drawings);

  const canvas = document.createElement('canvas');
  canvas.width = IMAGE.width;
  canvas.height = IMAGE.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponível');

  const at = (square: string) => {
    const { col, row } = cellOf(square);
    return { x: (flipped ? 7 - col : col) * CELL, y: (flipped ? 7 - row : row) * CELL };
  };
  for (let i = 0; i < 64; i++) {
    ctx.fillStyle = color(((i >> 3) + i) % 2 ? 'board-dark' : 'board-light');
    ctx.fillRect((i % 8) * CELL, (i >> 3) * CELL, CELL, CELL);
  }
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = tint;
  for (const square of [move.from, move.to]) ctx.fillRect(at(square).x, at(square).y, CELL, CELL);
  ctx.globalAlpha = 1;
  for (const { color: side, type, square } of movePieces([], fen)) {
    const image = images.get(side + type);
    if (image) ctx.drawImage(image, at(square).x, at(square).y, CELL, CELL);
  }

  // Selo no canto da casa, como no tabuleiro, mas sem sair da imagem.
  const seal = (x: number, y: number, size: number) => {
    const image = images.get('mark');
    const holder = art.querySelector('[data-share="mark"] > *');
    if (!image || !holder) return;
    ctx.beginPath();
    const round = getComputedStyle(holder).borderRadius.startsWith('18');
    ctx.roundRect(x, y, size, size, size * (round ? 0.18 : 0.5));
    ctx.fillStyle = getComputedStyle(holder).backgroundColor;
    ctx.fill();
    ctx.lineWidth = size * 0.08;
    ctx.strokeStyle = color('ebony');
    ctx.stroke();
    ctx.drawImage(image, x + size * 0.05, y + size * 0.05, size * 0.9, size * 0.9);
  };
  const target = at(move.to);
  const size = CELL * 0.44;
  seal(
    Math.min(target.x + CELL * 0.72, BOARD - size - 6),
    Math.max(target.y - CELL * 0.16, 6),
    size,
  );

  ctx.fillStyle = color('ground', paper);
  ctx.fillRect(0, BOARD, IMAGE.width, IMAGE.height - BOARD);
  const width = IMAGE.width - 2 * PAD;
  const ink = color('ink', paper);
  const muted = color('muted', paper);
  ctx.fillStyle = ink;
  ctx.font = fonts.title;
  ctx.fillText(title, PAD, BOARD + 84);
  const titleEnd = PAD + ctx.measureText(title).width + 24;
  seal(titleEnd, BOARD + 36, 54);
  ctx.fillStyle = muted;
  ctx.font = fonts.label;
  ctx.fillText(label, titleEnd + 54 + 20, BOARD + 76);

  ctx.fillStyle = ink;
  ctx.font = fonts.text;
  wrap(ctx, comment, width, COMMENT_LINES).forEach((line, i) =>
    ctx.fillText(line, PAD, BOARD + 146 + i * 48),
  );

  const foot = IMAGE.height - 48;
  ctx.font = fonts.brand;
  const brand = ctx.measureText('blunder.lat').width;
  ctx.fillText('blunder.lat', IMAGE.width - PAD - brand, foot);
  ctx.drawImage(logo, IMAGE.width - PAD - brand - 64, foot - 38, 50, 50);
  ctx.fillStyle = muted;
  ctx.font = fonts.small;
  ctx.fillText(fit(ctx, players, width - brand - 110), PAD, foot - 1);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Sem imagem'))), 'image/png'),
  );
}
