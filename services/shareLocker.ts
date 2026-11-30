// "Share my locker" (v7.110.0): draws the locker door, its stickers and a row of Boss Bling into a picture
// (1080 x 1350, a phone-friendly portrait) and hands it to the phone's share sheet, or saves it.
// The stickers and buttons are the same SVGs the locker shows, copied from the page.
import { FLAIR, FLAIR_YEARS, flairForYear, type FlairYear } from '../data/flair';
import { BOSSES } from '../data/bosses';
import { stickerSpot } from '../components/LockerArt';

const W = 1080, H = 1350;

const svgImage = (svg: SVGSVGElement): Promise<HTMLImageElement | null> => new Promise(resolve => {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.querySelectorAll('animate, animateTransform').forEach(a => a.remove());
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
  const img = new Image();
  img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
  img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
  img.src = url;
});

const roundRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
};

/** Draws the picture from a rendered locker (`root` holds a LockerDoor). */
export const drawLocker = async (root: HTMLElement, name: string, flairCount: number, blingCount: number, year: FlairYear = 1): Promise<Blob | null> => {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  try { await document.fonts?.ready; } catch { /* fine */ }
  // The table.
  const wood = ctx.createLinearGradient(0, 0, 0, H);
  wood.addColorStop(0, '#4a321c'); wood.addColorStop(1, '#22170d');
  ctx.fillStyle = wood; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f3d27a';
  ctx.font = "800 64px Cinzel, Georgia, serif";
  ctx.fillText(`${name.toUpperCase()}'S LOCKER`, W / 2, 96, W - 80);
  ctx.font = "400 30px Bungee, Impact, sans-serif";
  ctx.fillStyle = '#f6ecd8';
  ctx.fillText(`✨ ${flairCount} / ${FLAIR.length} FLAIR   ·   📌 ${blingCount} / ${BOSSES.length} BOSS BLING`, W / 2, 148, W - 80);
  ctx.font = "600 24px Poppins, sans-serif"; ctx.fillStyle = '#c9b48c';
  ctx.fillText(`THE ${FLAIR_YEARS.find(y => y.year === year)!.name.toUpperCase()} STICKERS`, W / 2, 180, W - 80);
  // The door.
  const dx = 190, dy = 190, dw = 700, dh = 930;
  const steel = ctx.createLinearGradient(0, dy, 0, dy + dh);
  steel.addColorStop(0, '#3d73a6'); steel.addColorStop(.4, '#2f5d8a'); steel.addColorStop(1, '#234a70');
  ctx.fillStyle = steel; roundRect(ctx, dx, dy, dw, dh, 12); ctx.fill();
  ctx.strokeStyle = '#1b3a58'; ctx.lineWidth = 5; ctx.stroke();
  ctx.fillStyle = '#102a44';
  for (let i = 0; i < 6; i++) { ctx.fillRect(dx + 110, dy + 28 + i * 13, dw - 220, 6); }
  ctx.fillStyle = '#efe4b8'; ctx.save(); ctx.translate(dx + 40, dy + 130); ctx.rotate(-0.07);
  ctx.fillRect(0, 0, 250, 40); ctx.fillStyle = '#222'; ctx.textAlign = 'left'; ctx.font = "400 28px 'Permanent Marker', Bungee, cursive";
  ctx.fillText(`${name.toUpperCase()}'S`, 12, 30, 226); ctx.restore();
  ctx.textAlign = 'center';
  // Stickers, where the door puts them.
  const area = { x: dx + dw * .04, y: dy + dh * .185, w: dw * .81, h: dh * .72 };
  const size = area.w * .27;
  const sheet = flairForYear(year);
  for (let i = 0; i < sheet.length; i++) {
    const svg = root.querySelector(`.lk-slot[data-flair="${sheet[i].id}"]:not(.lk-empty) svg`) as SVGSVGElement | null;
    if (!svg) continue;
    const img = await svgImage(svg);
    if (!img) continue;
    const p = stickerSpot(i);
    ctx.save();
    ctx.translate(area.x + area.w * p.x / 100, area.y + area.h * p.y / 100);
    ctx.rotate(p.r * Math.PI / 180);
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
    ctx.restore();
  }
  // A row of Boss Bling under the door.
  const pins = BOSSES.map(b => root.querySelector(`.lk-pin[data-boss="${b.id}"]:not(.lk-empty) svg`) as SVGSVGElement | null).filter((s): s is SVGSVGElement => !!s).slice(0, 8);
  const pin = 104;
  const startX = W / 2 - (pins.length * (pin + 12) - 12) / 2;
  for (let i = 0; i < pins.length; i++) {
    const img = await svgImage(pins[i]);
    if (img) ctx.drawImage(img, startX + i * (pin + 12), dy + dh + 36, pin, pin);
  }
  ctx.fillStyle = '#c9b48c';
  ctx.font = "600 26px Poppins, sans-serif";
  ctx.fillText('WORD NERD · wordnerd-game.netlify.app', W / 2, H - 40);
  return new Promise(resolve => canvas.toBlob(b => resolve(b), 'image/png'));
};

/** Shares the picture (or saves it where sharing files isn't supported). Returns what happened. */
export const shareLocker = async (root: HTMLElement, name: string, flairCount: number, blingCount: number, year: FlairYear = 1): Promise<'shared' | 'saved' | 'failed'> => {
  const blob = await drawLocker(root, name, flairCount, blingCount, year);
  if (!blob) return 'failed';
  const file = new File([blob], `${name.replace(/[^A-Za-z0-9]+/g, '-') || 'my'}-word-nerd-locker.png`, { type: 'image/png' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: `${name}'s Word Nerd locker`, text: `My Word Nerd locker: ${flairCount} flair and ${blingCount} Boss Bling. Come see if you can beat it!` });
      return 'shared';
    }
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return 'shared';
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'saved';
};
