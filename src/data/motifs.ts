import { MotifBand, MotifId } from '../types/ceramic';

export interface MotifDefinition {
  id: MotifId;
  name: string;
  subtitle: string;
}

export const MOTIFS: MotifDefinition[] = [
  { id: 'fretwork', name: '回纹环带', subtitle: '富贵不断头' },
  { id: 'lotus', name: '缠枝莲纹', subtitle: '生生不息' },
  { id: 'waves', name: '海水江崖', subtitle: '福山寿海' },
  { id: 'plum', name: '冰梅折枝', subtitle: '暗香疏影' },
  { id: 'clouds', name: '如意云纹', subtitle: '祥云瑞气' },
];

export const MOTIF_BANDS: Array<{ id: MotifBand; label: string; yNorm: number; heightNorm: number }> = [
  { id: 'neck', label: '肩颈', yNorm: 0.21, heightNorm: 0.13 },
  { id: 'belly', label: '器腹', yNorm: 0.50, heightNorm: 0.24 },
  { id: 'foot', label: '近足', yNorm: 0.80, heightNorm: 0.15 },
];

/**
 * Procedurally renders seamless traditional Chinese ceramic motifs onto the offscreen paint canvas.
 * Canvas coordinates: x in [0, w] wraps 360° around the vessel; y=0 is rim, y=h is foot.
 */
export function drawTraditionalMotifBand(
  ctx: CanvasRenderingContext2D,
  motifId: MotifId,
  band: MotifBand,
  color: string
): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const bandInfo = MOTIF_BANDS.find((b) => b.id === band) ?? MOTIF_BANDS[1];
  const cy = bandInfo.yNorm * h;
  const bh = bandInfo.heightNorm * h;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Helper to draw subtle double border rings ("弦纹")
  const drawBorderLines = (topY: number, bottomY: number) => {
    ctx.globalAlpha = 0.82;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, topY);
    ctx.lineTo(w, topY);
    ctx.moveTo(0, bottomY);
    ctx.lineTo(w, bottomY);
    ctx.stroke();

    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, topY - 5);
    ctx.lineTo(w, topY - 5);
    ctx.moveTo(0, bottomY + 5);
    ctx.lineTo(w, bottomY + 5);
    ctx.stroke();
  };

  if (motifId === 'fretwork') {
    // 传统回纹 (Seamless Greek-key / Chinese Huiwen spiral fret)
    const topY = cy - bh * 0.42;
    const botY = cy + bh * 0.42;
    drawBorderLines(topY - 6, botY + 6);

    const units = 24;
    const step = w / units;
    const pad = 4;
    const uh = botY - topY - pad * 2;
    ctx.globalAlpha = 0.88;
    ctx.lineWidth = 2.4;

    for (let i = 0; i < units; i++) {
      const x = i * step;
      const y = topY + pad;
      const uw = step - 4;
      ctx.beginPath();
      ctx.moveTo(x + 2, y + uh);
      ctx.lineTo(x + 2, y);
      ctx.lineTo(x + uw, y);
      ctx.lineTo(x + uw, y + uh);
      ctx.lineTo(x + uw * 0.32, y + uh);
      ctx.lineTo(x + uw * 0.32, y + uh * 0.32);
      ctx.lineTo(x + uw * 0.72, y + uh * 0.32);
      ctx.lineTo(x + uw * 0.72, y + uh * 0.68);
      ctx.lineTo(x + uw * 0.52, y + uh * 0.68);
      ctx.stroke();
    }
  } else if (motifId === 'lotus') {
    // 缠枝莲纹 (Interlocking lotus scroll)
    const topY = cy - bh * 0.46;
    const botY = cy + bh * 0.46;
    drawBorderLines(topY - 6, botY + 6);

    const flowers = 6;
    const step = w / flowers;

    // Flowing vine wave
    ctx.globalAlpha = 0.78;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 4) {
      const angle = (x / w) * Math.PI * 2 * flowers;
      const y = cy + Math.sin(angle) * (bh * 0.25);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Lotus blossoms & curling leaves
    for (let i = 0; i < flowers; i++) {
      const fx = (i + 0.25) * step;
      const fy = cy + (i % 2 === 0 ? -bh * 0.08 : bh * 0.08);
      const radius = bh * 0.28;

      // Lotus petals
      ctx.save();
      ctx.translate(fx, fy);
      ctx.globalAlpha = 0.86;
      for (let p = 0; p < 8; p++) {
        const a = (p / 8) * Math.PI * 2;
        ctx.save();
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(0, -radius * 0.25);
        ctx.quadraticCurveTo(radius * 0.42, -radius * 0.75, 0, -radius);
        ctx.quadraticCurveTo(-radius * 0.42, -radius * 0.75, 0, -radius * 0.25);
        ctx.globalAlpha = 0.34;
        ctx.fill();
        ctx.globalAlpha = 0.88;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }
      // Lotus center
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.24, 0, Math.PI * 2);
      ctx.globalAlpha = 0.75;
      ctx.fill();
      ctx.restore();

      // Curled tendril leaf between flowers
      const lx = (i + 0.75) * step;
      const ly = cy + (i % 2 === 0 ? bh * 0.16 : -bh * 0.16);
      ctx.save();
      ctx.translate(lx, ly);
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.bezierCurveTo(-6, -22, 16, -20, 18, 2);
      ctx.bezierCurveTo(18, 14, 4, 16, 2, 4);
      ctx.stroke();

      // Small leaf fill
      ctx.beginPath();
      ctx.ellipse(-8, -6, 12, 5, -0.5, 0, Math.PI * 2);
      ctx.globalAlpha = 0.42;
      ctx.fill();
      ctx.restore();
    }
  } else if (motifId === 'waves') {
    // 海水江崖纹 (Scalloped oceanic waves)
    const topY = cy - bh * 0.4;
    const botY = cy + bh * 0.42;
    drawBorderLines(topY - 8, botY + 6);

    const cols = 16;
    const step = w / cols;
    const rows = 3;
    ctx.lineWidth = 2.0;

    for (let r = 0; r < rows; r++) {
      const rowY = topY + (r + 1) * ((botY - topY) / rows);
      const offsetX = (r % 2) * (step * 0.5);
      for (let c = -1; c <= cols + 1; c++) {
        const cx = c * step + offsetX;
        for (let ring = 1; ring <= 3; ring++) {
          ctx.globalAlpha = 0.82 - ring * 0.16;
          ctx.beginPath();
          ctx.arc(cx, rowY, (step * 0.52) * (ring / 3), Math.PI, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
  } else if (motifId === 'plum') {
    // 冰梅折枝 (Prunus blossoms & ink branches)
    const branches = 5;
    const step = w / branches;

    for (let i = 0; i < branches; i++) {
      const startX = i * step + 20;
      const startY = cy + (i % 2 === 0 ? bh * 0.32 : -bh * 0.25);
      const endX = startX + step * 0.78;
      const endY = cy + (i % 2 === 0 ? -bh * 0.28 : bh * 0.30);

      // Gnarled branch stroke
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo(
        (startX + endX) * 0.5,
        cy + (i % 2 === 0 ? -18 : 18),
        endX,
        endY
      );
      ctx.stroke();

      // Twig
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo((startX + endX) * 0.45, cy);
      ctx.lineTo((startX + endX) * 0.62, cy + (i % 2 === 0 ? 28 : -28));
      ctx.stroke();

      // 5-petal plum blossoms along branch
      const blossomSpots = [
        { x: startX + step * 0.22, y: startY + (endY - startY) * 0.24, r: 12 },
        { x: startX + step * 0.48, y: cy - 6, r: 15 },
        { x: startX + step * 0.68, y: endY + 4, r: 10 },
      ];
      for (const b of blossomSpots) {
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2 - Math.PI / 2;
          const px = b.x + Math.cos(a) * b.r * 0.58;
          const py = b.y + Math.sin(a) * b.r * 0.58;
          ctx.beginPath();
          ctx.arc(px, py, b.r * 0.42, 0, Math.PI * 2);
          ctx.globalAlpha = 0.35;
          ctx.fill();
          ctx.globalAlpha = 0.86;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        // Stamen dot
        ctx.beginPath();
        ctx.arc(b.x, b.y, 2.5, 0, Math.PI * 2);
        ctx.globalAlpha = 0.92;
        ctx.fill();
      }
    }
  } else if (motifId === 'clouds') {
    // 如意祥云纹 (Ruyi auspicious clouds)
    const topY = cy - bh * 0.44;
    const botY = cy + bh * 0.44;
    drawBorderLines(topY - 6, botY + 6);

    const clouds = 8;
    const step = w / clouds;

    for (let i = 0; i < clouds; i++) {
      const cx = (i + 0.5) * step;
      const yOffset = (i % 2 === 0 ? -1 : 1) * bh * 0.1;
      const y = cy + yOffset;
      const s = bh * 0.28;

      ctx.save();
      ctx.translate(cx, y);
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 2.2;

      // Ruyi cloud head
      ctx.beginPath();
      ctx.moveTo(-s * 1.4, s * 0.4);
      ctx.bezierCurveTo(-s * 1.1, -s * 0.6, -s * 0.35, -s * 0.85, 0, -s * 0.55);
      ctx.bezierCurveTo(s * 0.35, -s * 0.85, s * 1.1, -s * 0.6, s * 1.4, s * 0.4);
      ctx.bezierCurveTo(s * 0.85, s * 0.85, s * 0.35, s * 0.45, 0, s * 0.62);
      ctx.bezierCurveTo(-s * 0.35, s * 0.45, -s * 0.85, s * 0.85, -s * 1.4, s * 0.4);
      ctx.globalAlpha = 0.25;
      ctx.fill();
      ctx.globalAlpha = 0.86;
      ctx.stroke();

      // Inner scroll curl
      ctx.beginPath();
      ctx.arc(-s * 0.45, -s * 0.05, s * 0.22, 0.2, Math.PI * 1.65);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(s * 0.45, -s * 0.05, s * 0.22, -Math.PI * 0.65, Math.PI * 0.8);
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
}
