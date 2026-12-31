import * as THREE from 'three';
import type { PaintType } from './types';

export interface ProceduralTextures {
  concreteMap: THREE.CanvasTexture;
  concreteRough: THREE.CanvasTexture;
  darkConcreteMap: THREE.CanvasTexture;
  steelMap: THREE.CanvasTexture;
  hazardMap: THREE.CanvasTexture;
  woodBeamMap: THREE.CanvasTexture;
  shadowDisc: THREE.CanvasTexture;
  paintDecals: Record<PaintType, THREE.CanvasTexture>;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  isColor: boolean,
  repeat = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = maxAniso;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAniso: number): ProceduralTextures {
  const all: THREE.Texture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  // 1. Light architectural poured concrete panel (Portal 2 inspired test chamber)
  const [cCanvas, cCtx] = makeCanvas(512, 512);
  cCtx.fillStyle = '#dfe5ec';
  cCtx.fillRect(0, 0, 512, 512);
  // Subtle aggregate speckle
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 205 + Math.floor(Math.random() * 34);
    cCtx.fillStyle = `rgba(${v},${v + 3},${v + 7},0.28)`;
    cCtx.fillRect(x, y, 2, 2);
  }
  // Panel grid seams (2x2 tiles)
  cCtx.strokeStyle = 'rgba(71, 85, 105, 0.28)';
  cCtx.lineWidth = 3;
  cCtx.strokeRect(1.5, 1.5, 253, 253);
  cCtx.strokeRect(257.5, 1.5, 253, 253);
  cCtx.strokeRect(1.5, 257.5, 253, 253);
  cCtx.strokeRect(257.5, 257.5, 253, 253);
  // Formwork tie holes
  cCtx.fillStyle = 'rgba(71, 85, 105, 0.25)';
  const holes = [32, 224, 288, 480];
  for (const hx of holes) {
    for (const hy of holes) {
      cCtx.beginPath();
      cCtx.arc(hx, hy, 3.2, 0, Math.PI * 2);
      cCtx.fill();
    }
  }
  // Subtle inner highlight bevel
  cCtx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  cCtx.lineWidth = 1.5;
  cCtx.strokeRect(4, 4, 248, 248);
  cCtx.strokeRect(260, 4, 248, 248);
  cCtx.strokeRect(4, 260, 248, 248);
  cCtx.strokeRect(260, 260, 248, 248);
  const concreteMap = track(finalizeTexture(cCanvas, maxAniso, true));

  // Concrete roughness (linear)
  const [crCanvas, crCtx] = makeCanvas(256, 256);
  crCtx.fillStyle = '#c8c8c8';
  crCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2000; i++) {
    const v = 175 + Math.floor(Math.random() * 55);
    crCtx.fillStyle = `rgb(${v},${v},${v})`;
    crCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  crCtx.strokeStyle = '#ececec';
  crCtx.lineWidth = 2;
  crCtx.strokeRect(1, 1, 126, 126);
  crCtx.strokeRect(129, 1, 126, 126);
  crCtx.strokeRect(1, 129, 126, 126);
  crCtx.strokeRect(129, 129, 126, 126);
  const concreteRough = track(finalizeTexture(crCanvas, maxAniso, false));

  // 2. Dark slate concrete (non-paintable frames / contrast walls)
  const [dCanvas, dCtx] = makeCanvas(512, 512);
  dCtx.fillStyle = '#334155';
  dCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3500; i++) {
    const v = 38 + Math.floor(Math.random() * 26);
    dCtx.fillStyle = `rgba(${v},${v + 8},${v + 18},0.35)`;
    dCtx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  dCtx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  dCtx.lineWidth = 3;
  dCtx.strokeRect(1.5, 1.5, 253, 253);
  dCtx.strokeRect(257.5, 1.5, 253, 253);
  dCtx.strokeRect(1.5, 257.5, 253, 253);
  dCtx.strokeRect(257.5, 257.5, 253, 253);
  const darkConcreteMap = track(finalizeTexture(dCanvas, maxAniso, true));

  // 3. Brushed anodized steel
  const [sCanvas, sCtx] = makeCanvas(256, 256);
  sCtx.fillStyle = '#64748b';
  sCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const v = 92 + Math.floor(Math.random() * 26);
    sCtx.fillStyle = `rgba(${v},${v + 10},${v + 20},0.45)`;
    sCtx.fillRect(0, y, 256, 1.5);
  }
  const steelMap = track(finalizeTexture(sCanvas, maxAniso, true));

  // 4. Industrial amber hazard stripes
  const [hCanvas, hCtx] = makeCanvas(256, 256);
  hCtx.fillStyle = '#1e293b';
  hCtx.fillRect(0, 0, 256, 256);
  hCtx.fillStyle = '#f59e0b';
  for (let i = -256; i < 512; i += 64) {
    hCtx.beginPath();
    hCtx.moveTo(i, 0);
    hCtx.lineTo(i + 32, 0);
    hCtx.lineTo(i + 32 + 256, 256);
    hCtx.lineTo(i + 256, 256);
    hCtx.closePath();
    hCtx.fill();
  }
  const hazardMap = track(finalizeTexture(hCanvas, maxAniso, true));

  // 5. Warm engineered timber/composite for seesaw balance beam
  const [wCanvas, wCtx] = makeCanvas(512, 128);
  wCtx.fillStyle = '#b45309';
  wCtx.fillRect(0, 0, 512, 128);
  for (let y = 0; y < 128; y += 2) {
    const wave = Math.sin(y * 0.25) * 14;
    const r = Math.min(255, Math.max(0, 178 + wave + (Math.random() - 0.5) * 18));
    const g = Math.min(255, Math.max(0, 108 + wave * 0.6 + (Math.random() - 0.5) * 12));
    const b = Math.min(255, Math.max(0, 42 + wave * 0.3));
    wCtx.fillStyle = `rgb(${r},${g},${b})`;
    wCtx.fillRect(0, y, 512, 2);
  }
  // Metric tick marks along beam
  wCtx.fillStyle = 'rgba(255, 247, 237, 0.72)';
  for (let x = 32; x < 512; x += 64) {
    wCtx.fillRect(x, 0, 3, 18);
    wCtx.fillRect(x, 110, 3, 18);
  }
  const woodBeamMap = track(finalizeTexture(wCanvas, maxAniso, true));

  // 6. Soft radial contact shadow
  const [shCanvas, shCtx] = makeCanvas(128, 128);
  const grad = shCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.55)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.22)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const shadowDisc = track(finalizeTexture(shCanvas, maxAniso, true, false));

  // 7. Glossy organic paint decal textures with directional glyphs
  const makeDecal = (type: PaintType): THREE.CanvasTexture => {
    const [dc, ctx] = makeCanvas(256, 256);
    ctx.clearRect(0, 0, 256, 256);

    const palette: Record<PaintType, { fill: string; core: string; edge: string; glyph: string }> = {
      pull: { fill: '#4f46e5', core: '#818cf8', edge: '#312e81', glyph: '#eef2ff' },
      lowg: { fill: '#06b6d4', core: '#67e8f9', edge: '#0e7490', glyph: '#ecfeff' },
      highg: { fill: '#e11d48', core: '#fb7185', edge: '#881337', glyph: '#fff1f2' },
      repel: { fill: '#eab308', core: '#fde047', edge: '#854d0e', glyph: '#422006' },
    };
    const p = palette[type];

    // Organic splattered paint patch (rounded rectangle with brushed splatter edge)
    ctx.save();
    ctx.fillStyle = p.fill;
    ctx.beginPath();
    ctx.roundRect(14, 14, 228, 228, 42);
    ctx.fill();

    // Paint splatter droplets around border
    const drops = [
      [22, 48, 10],
      [234, 42, 11],
      [18, 212, 9],
      [236, 206, 12],
      [128, 10, 11],
      [136, 246, 10],
      [10, 130, 9],
      [246, 138, 10],
    ];
    for (const [dx, dy, r] of drops) {
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wet sheen gradient
    const rg = ctx.createRadialGradient(96, 86, 10, 128, 128, 128);
    rg.addColorStop(0, p.core);
    rg.addColorStop(0.55, p.fill);
    rg.addColorStop(1, p.edge);
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.roundRect(24, 24, 208, 208, 34);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Subtle crisp border ring
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(30, 30, 196, 196, 28);
    ctx.stroke();

    // High-contrast accessible glyph
    ctx.strokeStyle = p.glyph;
    ctx.fillStyle = p.glyph;
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (type === 'pull') {
      // Concentric target chevron
      ctx.beginPath();
      ctx.arc(128, 128, 44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(128, 128, 14, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'lowg') {
      // Upward buoyant chevrons
      for (const oy of [-28, 12]) {
        ctx.beginPath();
        ctx.moveTo(82, 140 + oy);
        ctx.lineTo(128, 96 + oy);
        ctx.lineTo(174, 140 + oy);
        ctx.stroke();
      }
    } else if (type === 'highg') {
      // Downward heavy chevrons
      for (const oy of [-12, 28]) {
        ctx.beginPath();
        ctx.moveTo(82, 96 + oy);
        ctx.lineTo(128, 140 + oy);
        ctx.lineTo(174, 96 + oy);
        ctx.stroke();
      }
    } else {
      // Repulsion double-ring + outward ticks
      ctx.beginPath();
      ctx.arc(128, 128, 28, 0, Math.PI * 2);
      ctx.stroke();
      for (let a = 0; a < 4; a++) {
        const ang = (a * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(128 + Math.cos(ang) * 44, 128 + Math.sin(ang) * 44);
        ctx.lineTo(128 + Math.cos(ang) * 68, 128 + Math.sin(ang) * 68);
        ctx.stroke();
      }
    }

    ctx.restore();
    return track(finalizeTexture(dc, maxAniso, true, false));
  };

  const paintDecals: Record<PaintType, THREE.CanvasTexture> = {
    pull: makeDecal('pull'),
    lowg: makeDecal('lowg'),
    highg: makeDecal('highg'),
    repel: makeDecal('repel'),
  };

  return {
    concreteMap,
    concreteRough,
    darkConcreteMap,
    steelMap,
    hazardMap,
    woodBeamMap,
    shadowDisc,
    paintDecals,
    dispose: () => all.forEach((t) => t.dispose()),
  };
}
