import * as THREE from 'three';
import { getGlazeById, PIGMENTS } from '../data/glazes';
import { drawTraditionalMotifBand } from '../data/motifs';
import { CraftAct, GlazeId, MotifBand, MotifId, PaintLayerSnapshot, PigmentId } from '../types/ceramic';

const TEX_W = 1024;
const TEX_H = 512;

interface CrackleSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  isPrimary: boolean;
  revealAt: number; // 0..1 threshold
}

/**
 * Multi-layer procedural offscreen texture engine for authentic ceramic visuals:
 *  - Three independent pigment alpha layers (Cobalt, Copper Red, Iron Brown) so raw muted
 *    bisque pigments authentically transform into luminous jewel colors during kiln firing.
 *  - Procedural Song-dynasty "Gold & Iron Thread" crackle (金丝铁线 / 冰裂纹) network.
 *  - Procedural glaze pooling, Jun kiln purple-crimson transmutation & Tenmoku star halos.
 *  - Dynamic bump map (wheel throwing ridges -> glass-smoothed glaze + recessed crackle).
 *  - Recessed foot bottom vermilion seal (底款印章) canvas texture.
 */
export class TextureComposer {
  private readonly pigmentLayers: Record<Exclude<PigmentId, 'erase'>, HTMLCanvasElement>;
  private readonly compositeCanvas: HTMLCanvasElement;
  private readonly compositeCtx: CanvasRenderingContext2D;
  private readonly bumpCanvas: HTMLCanvasElement;
  private readonly bumpCtx: CanvasRenderingContext2D;
  private readonly sealCanvas: HTMLCanvasElement;
  private readonly sealCtx: CanvasRenderingContext2D;
  private readonly glazePatternCanvas: HTMLCanvasElement;
  private readonly tempTintCanvas: HTMLCanvasElement;
  private readonly tempTintCtx: CanvasRenderingContext2D;

  public readonly colorTexture: THREE.CanvasTexture;
  public readonly bumpTexture: THREE.CanvasTexture;
  public readonly sealTexture: THREE.CanvasTexture;

  private crackleSegments: CrackleSegment[] = [];
  private cachedGlazeId: GlazeId | null = null;
  private lastCracklePopIndex = 0;

  constructor() {
    this.pigmentLayers = {
      cobalt: this.createCanvas(TEX_W, TEX_H),
      copperRed: this.createCanvas(TEX_W, TEX_H),
      ironBrown: this.createCanvas(TEX_W, TEX_H),
    };

    this.compositeCanvas = this.createCanvas(TEX_W, TEX_H);
    this.compositeCtx = this.compositeCanvas.getContext('2d')!;

    this.tempTintCanvas = this.createCanvas(TEX_W, TEX_H);
    this.tempTintCtx = this.tempTintCanvas.getContext('2d')!;

    this.glazePatternCanvas = this.createCanvas(TEX_W, TEX_H);

    this.bumpCanvas = this.createCanvas(512, 256);
    this.bumpCtx = this.bumpCanvas.getContext('2d')!;

    this.sealCanvas = this.createCanvas(256, 256);
    this.sealCtx = this.sealCanvas.getContext('2d')!;

    this.colorTexture = new THREE.CanvasTexture(this.compositeCanvas);
    this.colorTexture.colorSpace = THREE.SRGBColorSpace;
    this.colorTexture.wrapS = THREE.RepeatWrapping;
    this.colorTexture.wrapT = THREE.ClampToEdgeWrapping;
    this.colorTexture.anisotropy = 8;

    this.bumpTexture = new THREE.CanvasTexture(this.bumpCanvas);
    this.bumpTexture.wrapS = THREE.RepeatWrapping;
    this.bumpTexture.wrapT = THREE.ClampToEdgeWrapping;

    this.sealTexture = new THREE.CanvasTexture(this.sealCanvas);
    this.sealTexture.colorSpace = THREE.SRGBColorSpace;

    this.generateCrackleNetwork();
    this.renderSealTexture('丙午年制');
    this.compose({
      act: 'sculpt',
      glazeId: 'qinghua',
      kilnMaturity: 0,
      crackleProgress: 0,
    });
  }

  private createCanvas(w: number, h: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  /**
   * Paints a soft, organic brush dab directly at UV coordinates on the 3D ceramic surface.
   * Seamlessly wraps across the u=0 / u=1 seam so strokes never clip around the back.
   */
  public paintAtUv(
    u: number,
    v: number,
    pigment: PigmentId,
    brushSize: number,
    wetness: number,
    prevUv?: { u: number; v: number }
  ): void {
    const cx = (((u % 1) + 1) % 1) * TEX_W;
    // Note: CanvasTexture flipY = true -> v=1 is top (y=0), v=0 is bottom (y=TEX_H)
    const cy = (1 - Math.max(0.015, Math.min(0.97, v))) * TEX_H;

    const steps = (() => {
      if (!prevUv) return [{ x: cx, y: cy }];
      const px = (((prevUv.u % 1) + 1) % 1) * TEX_W;
      const py = (1 - Math.max(0.015, Math.min(0.97, prevUv.v))) * TEX_H;
      let dx = cx - px;
      // Handle wrap-around shortest arc across x=0/TEX_W seam
      if (dx > TEX_W * 0.5) dx -= TEX_W;
      if (dx < -TEX_W * 0.5) dx += TEX_W;
      const dy = cy - py;
      const dist = Math.hypot(dx, dy);
      const count = Math.max(1, Math.min(48, Math.ceil(dist / Math.max(2, brushSize * 0.24))));
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 1; i <= count; i++) {
        const f = i / count;
        pts.push({
          x: (((px + dx * f) % TEX_W) + TEX_W) % TEX_W,
          y: py + dy * f,
        });
      }
      return pts;
    })();

    const radius = Math.max(3, brushSize);

    if (pigment === 'erase') {
      (Object.keys(this.pigmentLayers) as Array<Exclude<PigmentId, 'erase'>>).forEach((key) => {
        const ctx = this.pigmentLayers[key].getContext('2d')!;
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        for (const pt of steps) {
          this.drawWrappedDab(ctx, pt.x, pt.y, radius * 1.25, 0.72, false);
        }
        ctx.restore();
      });
      return;
    }

    const ctx = this.pigmentLayers[pigment].getContext('2d')!;
    const alpha = 0.24 + wetness * 0.44;
    for (const pt of steps) {
      this.drawWrappedDab(ctx, pt.x, pt.y, radius, alpha, wetness > 0.45);
    }
  }

  private drawWrappedDab(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    alpha: number,
    bleed: boolean
  ): void {
    const offsets = [0];
    if (x < radius * 2) offsets.push(TEX_W);
    if (x > TEX_W - radius * 2) offsets.push(-TEX_W);

    for (const ox of offsets) {
      const gx = x + ox;
      const grad = ctx.createRadialGradient(gx, y, radius * 0.12, gx, y, radius);
      grad.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
      grad.addColorStop(0.58, `rgba(255, 255, 255, ${(alpha * 0.68).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(gx, y, radius, 0, Math.PI * 2);
      ctx.fill();

      // Subtle mineral ink pooling ("铁锈斑" / bisque capillary absorption)
      if (bleed && Math.random() < 0.35) {
        const jitterX = gx + (Math.random() - 0.5) * radius * 0.6;
        const jitterY = y + (Math.random() - 0.5) * radius * 0.6;
        ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.22).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(jitterX, jitterY, radius * (0.2 + Math.random() * 0.25), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /**
   * Stamps a full 360° traditional Chinese ceramic decorative motif onto the selected band.
   */
  public stampMotif(motifId: MotifId, band: MotifBand, pigment: PigmentId): void {
    const targetPigment: Exclude<PigmentId, 'erase'> = pigment === 'erase' ? 'cobalt' : pigment;
    const ctx = this.pigmentLayers[targetPigment].getContext('2d')!;
    drawTraditionalMotifBand(ctx, motifId, band, '#ffffff');
  }

  public clearPaint(): void {
    (Object.keys(this.pigmentLayers) as Array<Exclude<PigmentId, 'erase'>>).forEach((key) => {
      const ctx = this.pigmentLayers[key].getContext('2d')!;
      ctx.clearRect(0, 0, TEX_W, TEX_H);
    });
  }

  public exportPaintDataUrl(): string {
    return this.pigmentLayers.cobalt.toDataURL('image/png');
  }

  public getPaintSnapshot(): PaintLayerSnapshot {
    return {
      cobalt: this.pigmentLayers.cobalt.getContext('2d')!.getImageData(0, 0, TEX_W, TEX_H),
      copperRed: this.pigmentLayers.copperRed.getContext('2d')!.getImageData(0, 0, TEX_W, TEX_H),
      ironBrown: this.pigmentLayers.ironBrown.getContext('2d')!.getImageData(0, 0, TEX_W, TEX_H),
    };
  }

  public restorePaintSnapshot(snapshot: PaintLayerSnapshot): void {
    this.pigmentLayers.cobalt.getContext('2d')!.putImageData(snapshot.cobalt, 0, 0);
    this.pigmentLayers.copperRed.getContext('2d')!.putImageData(snapshot.copperRed, 0, 0);
    this.pigmentLayers.ironBrown.getContext('2d')!.putImageData(snapshot.ironBrown, 0, 0);
  }

  public loadPaintDataUrl(dataUrl: string, onLoaded?: () => void): void {
    this.clearPaint();
    if (!dataUrl) {
      onLoaded?.();
      return;
    }
    const img = new Image();
    img.onload = () => {
      this.pigmentLayers.cobalt.getContext('2d')!.drawImage(img, 0, 0, TEX_W, TEX_H);
      onLoaded?.();
    };
    img.src = dataUrl;
  }

  /**
   * Generates a procedural organic ice-crackle network ("金丝铁线" / "冰裂纹") across the glaze.
   */
  private generateCrackleNetwork(): void {
    const segments: CrackleSegment[] = [];
    // Seeded pseudo-random for tasteful deterministic aesthetic
    let seed = 1096;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const cols = 14;
    const rows = 7;
    const cellW = TEX_W / cols;
    const cellH = TEX_H / rows;
    const grid: Array<Array<{ x: number; y: number }>> = [];

    for (let r = 0; r <= rows; r++) {
      const rowPts: Array<{ x: number; y: number }> = [];
      for (let c = 0; c < cols; c++) {
        const jx = (rand() - 0.5) * cellW * 0.62;
        const jy = (rand() - 0.5) * cellH * 0.62;
        rowPts.push({
          x: c * cellW + cellW * 0.5 + jx,
          y: r * cellH + jy,
        });
      }
      grid.push(rowPts);
    }

    // Connect organic web polygons wrapping smoothly across left/right edges
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const p = grid[r][c];
        const right = grid[r][(c + 1) % cols];
        const down = grid[r + 1][c];
        const diag = grid[r + 1][(c + 1) % cols];

        const rx = c === cols - 1 ? right.x + TEX_W : right.x;
        const dx = c === cols - 1 ? diag.x + TEX_W : diag.x;

        // Primary dark iron-thread edges
        segments.push({
          x1: p.x,
          y1: p.y,
          x2: rx,
          y2: right.y,
          isPrimary: true,
          revealAt: rand() * 0.68,
        });
        segments.push({
          x1: p.x,
          y1: p.y,
          x2: down.x,
          y2: down.y,
          isPrimary: true,
          revealAt: rand() * 0.68,
        });

        // Secondary golden-thread diagonal & hairline fractures
        if (rand() < 0.72) {
          segments.push({
            x1: p.x,
            y1: p.y,
            x2: dx,
            y2: diag.y,
            isPrimary: false,
            revealAt: 0.28 + rand() * 0.7,
          });
        }
        if (rand() < 0.55) {
          const midX = (p.x + dx) * 0.5;
          const midY = (p.y + diag.y) * 0.5;
          segments.push({
            x1: midX,
            y1: midY,
            x2: down.x,
            y2: down.y,
            isPrimary: false,
            revealAt: 0.4 + rand() * 0.58,
          });
        }
      }
    }

    segments.sort((a, b) => a.revealAt - b.revealAt);
    this.crackleSegments = segments;
  }

  /**
   * Renders the artistic base texture for the chosen Chinese glaze onto glazePatternCanvas.
   */
  private buildGlazeBasePattern(glazeId: GlazeId): void {
    if (this.cachedGlazeId === glazeId) return;
    this.cachedGlazeId = glazeId;

    const glaze = getGlazeById(glazeId);
    const ctx = this.glazePatternCanvas.getContext('2d')!;
    ctx.clearRect(0, 0, TEX_W, TEX_H);

    // Base vertical glaze flow gradient (thinner near rim, richer pooling near belly/foot)
    const grad = ctx.createLinearGradient(0, 0, 0, TEX_H);
    grad.addColorStop(0.0, glaze.rimColor);
    grad.addColorStop(0.06, glaze.baseColor);
    grad.addColorStop(0.55, glaze.baseColor);
    grad.addColorStop(0.92, glaze.secondaryColor);
    grad.addColorStop(1.0, glaze.rimColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, TEX_W, TEX_H);

    // Glaze-specific kiln artistry
    if (glazeId === 'junyao') {
      // 钧窑窑变: organic flowing crimson-rose & lavender-purple clouds across sky-blue glaze
      let seed = 407;
      const rand = () => {
        seed = (seed * 48271) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < 16; i++) {
        const cx = rand() * TEX_W;
        const cy = TEX_H * (0.2 + rand() * 0.55);
        const rx = 85 + rand() * 160;
        const ry = 70 + rand() * 140;
        const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(rx, ry));
        const isCrimson = i % 3 !== 0;
        g.addColorStop(0, isCrimson ? 'rgba(155, 38, 78, 0.62)' : 'rgba(130, 88, 152, 0.52)');
        g.addColorStop(0.55, isCrimson ? 'rgba(116, 48, 92, 0.28)' : 'rgba(92, 134, 178, 0.25)');
        g.addColorStop(1, 'rgba(104, 147, 179, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, TEX_W, TEX_H);
      }
      // Subtle vertical glaze tear drips ("垂釉")
      ctx.fillStyle = 'rgba(218, 236, 245, 0.14)';
      for (let i = 0; i < 28; i++) {
        const x = rand() * TEX_W;
        const w = 4 + rand() * 12;
        const h = 90 + rand() * 240;
        ctx.fillRect(x, 12 + rand() * 140, w, h);
      }
    } else if (glazeId === 'tenmoku') {
      // 曜变天目: dark iron-black cosmic sheen with iridescent sapphire/violet/gold oil-spot halos
      let seed = 991;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      // Hare's fur subtle golden-brown vertical streaks near rim
      for (let i = 0; i < 110; i++) {
        const x = rand() * TEX_W;
        const y0 = 14 + rand() * 80;
        const len = 55 + rand() * 170;
        const lg = ctx.createLinearGradient(x, y0, x, y0 + len);
        lg.addColorStop(0, 'rgba(154, 110, 68, 0.28)');
        lg.addColorStop(1, 'rgba(20, 20, 26, 0)');
        ctx.strokeStyle = lg;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x, y0);
        ctx.lineTo(x + (rand() - 0.5) * 4, y0 + len);
        ctx.stroke();
      }
      // Iridescent cosmic yohen spots ("曜变星斑")
      for (let i = 0; i < 54; i++) {
        const cx = rand() * TEX_W;
        const cy = TEX_H * (0.14 + rand() * 0.72);
        const r = 8 + rand() * 24;
        const halo = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
        halo.addColorStop(0, 'rgba(18, 20, 28, 0.95)');
        halo.addColorStop(0.45, 'rgba(56, 128, 224, 0.58)');
        halo.addColorStop(0.74, 'rgba(148, 86, 196, 0.42)');
        halo.addColorStop(0.9, 'rgba(206, 168, 92, 0.22)');
        halo.addColorStop(1, 'rgba(18, 18, 24, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (glazeId === 'ruyao') {
      // 汝窑天青: ultra-delicate celadon jade mottling
      let seed = 311;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < 32; i++) {
        const cx = rand() * TEX_W;
        const cy = rand() * TEX_H;
        const r = 60 + rand() * 120;
        const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(176, 208, 210, 0.16)' : 'rgba(92, 128, 134, 0.15)');
        g.addColorStop(1, 'rgba(142, 177, 180, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, TEX_W, TEX_H);
      }
    } else if (glazeId === 'jihong') {
      // 霁红釉: subtle ruby depth & crisp white "灯草口" rim band
      const lipGrad = ctx.createLinearGradient(0, 0, 0, 34);
      lipGrad.addColorStop(0, '#f3ece0');
      lipGrad.addColorStop(0.45, '#e8cfc2');
      lipGrad.addColorStop(1, 'rgba(141, 25, 32, 0)');
      ctx.fillStyle = lipGrad;
      ctx.fillRect(0, 0, TEX_W, 34);
    }
  }

  /**
   * Recomposes the active PBR color map & bump map for the current act, glaze, firing maturity,
   * and crackle progress. Returns the number of newly snapped crackle lines (for audio cues).
   */
  public compose(params: {
    act: CraftAct;
    glazeId: GlazeId;
    kilnMaturity: number; // 0..1
    crackleProgress: number; // 0..1
  }): number {
    const { act, glazeId, kilnMaturity, crackleProgress } = params;
    const ctx = this.compositeCtx;
    const glaze = getGlazeById(glazeId);

    // 1. Base substrate (wet clay -> dry bisque -> vitrified glaze)
    if (act === 'sculpt') {
      const clayGrad = ctx.createLinearGradient(0, 0, 0, TEX_H);
      clayGrad.addColorStop(0, '#9e846b');
      clayGrad.addColorStop(0.5, '#8c725a');
      clayGrad.addColorStop(1, '#755d47');
      ctx.fillStyle = clayGrad;
      ctx.fillRect(0, 0, TEX_W, TEX_H);

      // Subtle wet throwing bands
      for (let y = 0; y < TEX_H; y += 6) {
        const shade = Math.sin(y * 0.27) * 0.045;
        ctx.fillStyle = shade > 0 ? `rgba(255,244,230,${shade})` : `rgba(38,26,16,${-shade})`;
        ctx.fillRect(0, y, TEX_W, 3);
      }
    } else if (act === 'paint') {
      // Dry unglazed pale porcelain bisque ("素坯")
      const bisqueGrad = ctx.createLinearGradient(0, 0, 0, TEX_H);
      bisqueGrad.addColorStop(0, '#ece6dc');
      bisqueGrad.addColorStop(0.55, '#e4ddd2');
      bisqueGrad.addColorStop(1, '#d7cec0');
      ctx.fillStyle = bisqueGrad;
      ctx.fillRect(0, 0, TEX_W, TEX_H);

      // Subtle porcelain clay grain
      for (let y = 0; y < TEX_H; y += 8) {
        ctx.fillStyle = 'rgba(130, 118, 102, 0.035)';
        ctx.fillRect(0, y, TEX_W, 2);
      }
    } else {
      // Act 3 (Kiln) or Act 4 (Gallery): blend from bisque into full vitrified glaze
      this.buildGlazeBasePattern(glazeId);
      const glazeBlend = act === 'gallery' ? 1 : Math.min(1, Math.max(0.25, kilnMaturity * 1.15));

      ctx.fillStyle = '#e3dcd0';
      ctx.fillRect(0, 0, TEX_W, TEX_H);
      ctx.save();
      ctx.globalAlpha = glazeBlend;
      ctx.drawImage(this.glazePatternCanvas, 0, 0);
      ctx.restore();
    }

    // 2. Composite painted underglaze pigments (skip during raw wet clay throwing)
    if (act !== 'sculpt') {
      const fireFactor = act === 'paint' ? 0 : act === 'gallery' ? 1 : kilnMaturity;
      // Dark glazes (Jihong / Tenmoku) subtly veil underglaze strokes beneath thick glass glaze
      const glazeVeilAlpha =
        act === 'paint'
          ? 0.92
          : glazeId === 'tenmoku'
          ? 0.35
          : glazeId === 'jihong'
          ? 0.42
          : glazeId === 'junyao'
          ? 0.65
          : glazeId === 'ruyao'
          ? 0.78
          : 0.96;

      (['cobalt', 'copperRed', 'ironBrown'] as const).forEach((pid) => {
        const def = PIGMENTS.find((p) => p.id === pid)!;
        const cRaw = new THREE.Color(def.rawColor);
        const cFired = new THREE.Color(def.firedColor);
        const cNow = cRaw.clone().lerp(cFired, fireFactor);

        const tctx = this.tempTintCtx;
        tctx.clearRect(0, 0, TEX_W, TEX_H);
        tctx.globalCompositeOperation = 'source-over';
        tctx.drawImage(this.pigmentLayers[pid], 0, 0);
        tctx.globalCompositeOperation = 'source-in';
        tctx.fillStyle = `#${cNow.getHexString()}`;
        tctx.fillRect(0, 0, TEX_W, TEX_H);
        tctx.globalCompositeOperation = 'source-over';

        ctx.save();
        ctx.globalAlpha = glazeVeilAlpha;
        ctx.globalCompositeOperation = glazeId === 'tenmoku' && act !== 'paint' ? 'screen' : 'multiply';
        ctx.drawImage(this.tempTintCanvas, 0, 0);
        ctx.restore();
      });
    }

    // 3. Animated Song-dynasty crackle ("金丝铁线" / "冰裂纹") during Act 4 cooling
    let newlySnapped = 0;
    if (act === 'gallery' && glaze.hasCrackle && crackleProgress > 0.005) {
      ctx.save();
      ctx.lineCap = 'round';
      let visibleCount = 0;

      for (const seg of this.crackleSegments) {
        if (seg.revealAt > crackleProgress) break;
        visibleCount++;
        const localAlpha = Math.min(1, (crackleProgress - seg.revealAt) * 14);
        ctx.strokeStyle = seg.isPrimary
          ? glaze.crackleColor ?? 'rgba(54, 46, 38, 0.55)'
          : glaze.crackleGoldTint ?? 'rgba(182, 138, 76, 0.48)';
        ctx.lineWidth = seg.isPrimary ? 1.55 : 0.95;
        ctx.globalAlpha = localAlpha;

        // Draw wrapped segment if it crosses seam
        const drawSeg = (ox: number) => {
          ctx.beginPath();
          ctx.moveTo(seg.x1 + ox, seg.y1);
          ctx.lineTo(seg.x2 + ox, seg.y2);
          ctx.stroke();
        };
        drawSeg(0);
        if (seg.x2 > TEX_W) drawSeg(-TEX_W);
      }
      ctx.restore();

      if (visibleCount > this.lastCracklePopIndex) {
        newlySnapped = visibleCount - this.lastCracklePopIndex;
        this.lastCracklePopIndex = visibleCount;
      }
    } else if (crackleProgress <= 0.005) {
      this.lastCracklePopIndex = 0;
    }

    // 4. Update procedural bump map
    this.composeBump(act, glaze.hasCrackle ? crackleProgress : 0);

    this.colorTexture.needsUpdate = true;
    this.bumpTexture.needsUpdate = true;
    return newlySnapped;
  }

  private composeBump(act: CraftAct, crackleProgress: number): void {
    const ctx = this.bumpCtx;
    const w = this.bumpCanvas.width;
    const h = this.bumpCanvas.height;

    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);

    // Horizontal wheel-throwing grooves strongest during clay sculpting, softened under glass glaze
    const grooveAmp = act === 'sculpt' ? 28 : act === 'paint' ? 14 : 6;
    for (let y = 0; y < h; y++) {
      const wave =
        Math.sin(y * 0.95) * 0.6 + Math.sin(y * 2.3) * 0.25 + Math.cos(y * 0.35) * 0.15;
      const lum = Math.round(128 + wave * grooveAmp);
      ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
      ctx.fillRect(0, y, w, 1);
    }

    // Subtle recessed crackle grooves in glaze bump map
    if (act === 'gallery' && crackleProgress > 0.01) {
      ctx.save();
      ctx.strokeStyle = '#484848';
      ctx.lineWidth = 0.85;
      const sx = w / TEX_W;
      const sy = h / TEX_H;
      for (const seg of this.crackleSegments) {
        if (seg.revealAt > crackleProgress) break;
        ctx.beginPath();
        ctx.moveTo(seg.x1 * sx, seg.y1 * sy);
        ctx.lineTo(seg.x2 * sx, seg.y2 * sy);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /**
   * Renders the unglazed recessed stoneware foot + vermilion square chop seal ("底款").
   */
  public renderSealTexture(text: string): void {
    const ctx = this.sealCtx;
    const size = this.sealCanvas.width;

    // Warm unglazed stoneware foot base ("露胎圈足")
    const bg = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
    bg.addColorStop(0, '#e3d9c8');
    bg.addColorStop(0.78, '#d4c6b0');
    bg.addColorStop(0.94, '#b8a48b');
    bg.addColorStop(1, '#8c7862');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    // Subtle concentric lathe trim marks on the foot base
    ctx.strokeStyle = 'rgba(105, 88, 70, 0.14)';
    ctx.lineWidth = 1.2;
    for (let r = 18; r < size * 0.48; r += 11) {
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Square vermilion seal stamp
    const clean = (text.trim() || '丙午年制').slice(0, 4);
    const box = size * 0.46;
    const x0 = (size - box) / 2;
    const y0 = (size - box) / 2;

    ctx.save();
    // Slight organic stamped ink feel
    ctx.fillStyle = '#9e211e';
    ctx.fillRect(x0, y0, box, box);

    ctx.strokeStyle = '#efe3d8';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(x0 + 6, y0 + 6, box - 12, box - 12);

    ctx.fillStyle = '#f6ebe0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const chars = clean.split('');
    if (chars.length === 1) {
      ctx.font = `700 ${Math.round(box * 0.54)}px "Noto Serif SC", serif`;
      ctx.fillText(chars[0], size / 2, size / 2 + 2);
    } else if (chars.length === 2) {
      ctx.font = `700 ${Math.round(box * 0.38)}px "Noto Serif SC", serif`;
      ctx.fillText(chars[0], size / 2, y0 + box * 0.31);
      ctx.fillText(chars[1], size / 2, y0 + box * 0.71);
    } else {
      // Classic 2x2 traditional Chinese seal reading order (right column top->bottom, left column top->bottom)
      ctx.font = `700 ${Math.round(box * 0.34)}px "Noto Serif SC", serif`;
      const pos = [
        [0.69, 0.32],
        [0.69, 0.70],
        [0.31, 0.32],
        [0.31, 0.70],
      ];
      chars.forEach((ch, idx) => {
        const [px, py] = pos[idx];
        ctx.fillText(ch, x0 + box * px, y0 + box * py);
      });
    }
    ctx.restore();

    this.sealTexture.needsUpdate = true;
  }

  public dispose(): void {
    this.colorTexture.dispose();
    this.bumpTexture.dispose();
    this.sealTexture.dispose();
  }
}
