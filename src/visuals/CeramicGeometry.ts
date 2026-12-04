import * as THREE from 'three';
import { CeramicProfile, SculptTool } from '../types/ceramic';

const MIN_RADIUS = 0.22;
const MAX_RADIUS = 1.56;
const MIN_HEIGHT = 1.25;
const MAX_HEIGHT = 3.55;

/**
 * Generates a thick-walled, museum-quality 3D porcelain geometry from the 1D radial profile:
 * - Authentic recessed Chinese foot ring (圈足)
 * - Oversampled silky-smooth outer wall with clean [0..1] painting UVs
 * - Rounded rim lip (口沿)
 * - Full interior cavity so looking into bowls/vases reveals real thickness & glaze depth
 */
export function buildCeramicGeometry(
  profile: CeramicProfile,
  radialSegments = 96
): THREE.BufferGeometry {
  const { points, height } = profile;

  // 1. Oversample outer profile using CatmullRomCurve3 for silky curvature
  const outerControlPts = points.map((p) => new THREE.Vector3(p.r, p.t * height, 0));
  const outerCurve = new THREE.CatmullRomCurve3(outerControlPts, false, 'centripetal', 0.45);
  const outerSamples = 64;
  const outerPts: THREE.Vector2[] = [];

  for (let i = 0; i <= outerSamples; i++) {
    const u = i / outerSamples;
    const v3 = outerCurve.getPoint(u);
    outerPts.push(new THREE.Vector2(Math.max(0.14, v3.x), Math.max(0, v3.y)));
  }

  const footR = outerPts[0].x;
  const footThickness = Math.min(0.11, footR * 0.24);
  const footRecessH = 0.075;
  const wallThickness = 0.085;

  // Build closed ring path with explicit V coordinates for clean UV mapping
  // Exterior wall: V in [0.02 .. 0.96] -> maps cleanly onto paintCanvas (bottom -> rim)
  // Interior & foot: V pinned near edges so exterior brushwork never bleeds weirdly inside
  const ringPts: Array<{ r: number; y: number; v: number }> = [];

  // Recessed foot bottom center -> inner foot wall -> foot ring rim
  ringPts.push({ r: 0.002, y: footRecessH, v: 0.005 });
  ringPts.push({ r: Math.max(0.08, footR - footThickness), y: footRecessH, v: 0.005 });
  ringPts.push({ r: Math.max(0.09, footR - footThickness * 0.85), y: 0.004, v: 0.008 });
  ringPts.push({ r: footR * 0.985, y: 0.0, v: 0.012 });

  // Outer wall (from foot to rim)
  for (let i = 0; i < outerPts.length; i++) {
    const p = outerPts[i];
    const t = i / (outerPts.length - 1);
    ringPts.push({ r: p.x, y: p.y, v: 0.015 + t * 0.955 });
  }

  // Smooth rounded rim lip
  const rim = outerPts[outerPts.length - 1];
  const halfWall = wallThickness * 0.5;
  const innerRimR = Math.max(0.12, rim.x - wallThickness);
  ringPts.push({ r: rim.x - halfWall * 0.35, y: rim.y + halfWall * 0.72, v: 0.985 });
  ringPts.push({ r: rim.x - halfWall, y: rim.y + halfWall * 0.92, v: 0.992 });
  ringPts.push({ r: innerRimR + halfWall * 0.25, y: rim.y + halfWall * 0.65, v: 0.996 });

  // Interior wall curving cleanly inside the outer wall down to inner base
  const innerSteps = 28;
  const innerFloorY = Math.min(height * 0.14, 0.24);
  for (let i = innerSteps; i >= 0; i--) {
    const frac = i / innerSteps;
    const outerIdx = Math.round(frac * (outerPts.length - 1));
    const op = outerPts[outerIdx];
    if (op.y < innerFloorY) continue;
    const localWall = Math.min(wallThickness * (1.0 + (1.0 - frac) * 0.25), op.x * 0.45);
    const r = Math.max(0.06, op.x - localWall);
    ringPts.push({ r, y: op.y, v: 0.998 });
  }

  // Close inner bottom floor
  ringPts.push({ r: 0.002, y: innerFloorY - 0.01, v: 0.999 });

  // Build indexed Lathe BufferGeometry manually for exact UVs and crisp normals
  const ringCount = ringPts.length;
  const cols = radialSegments + 1;
  const positions = new Float32Array(ringCount * cols * 3);
  const uvs = new Float32Array(ringCount * cols * 2);
  const indices: number[] = [];

  let pIdx = 0;
  let uvIdx = 0;

  for (let i = 0; i < ringCount; i++) {
    const { r, y, v } = ringPts[i];
    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      positions[pIdx++] = r * sinT;
      positions[pIdx++] = y;
      positions[pIdx++] = r * cosT;

      uvs[uvIdx++] = u;
      uvs[uvIdx++] = v;
    }
  }

  for (let i = 0; i < ringCount - 1; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Builds delicate luminous silhouette guide curves (left + right + rings) for Act 1 classical presets.
 */
export function buildPresetGuideGroup(profile: CeramicProfile): THREE.Group {
  const group = new THREE.Group();
  const { points, height } = profile;

  const ctrl = points.map((p) => new THREE.Vector3(p.r + 0.018, p.t * height, 0));
  const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal', 0.45);
  const sampled = curve.getPoints(48);

  const lineMat = new THREE.LineBasicMaterial({
    color: 0xd8b982,
    transparent: true,
    opacity: 0.45,
  });

  // 4 meridian silhouettes at 90-degree intervals
  for (let k = 0; k < 4; k++) {
    const angle = (k / 4) * Math.PI * 2;
    const pts = sampled.map(
      (v) => new THREE.Vector3(v.x * Math.cos(angle), v.y, v.x * Math.sin(angle))
    );
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    group.add(new THREE.Line(geo, lineMat));
  }

  // Rim and widest belly horizontal guide rings
  const ringIndices = [0, Math.floor(sampled.length * 0.5), sampled.length - 1];
  for (const idx of ringIndices) {
    const v = sampled[idx];
    const ringPts: THREE.Vector3[] = [];
    const segs = 64;
    for (let s = 0; s <= segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      ringPts.push(new THREE.Vector3(v.x * Math.cos(a), v.y, v.x * Math.sin(a)));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(ringPts);
    group.add(new THREE.Line(geo, lineMat));
  }

  return group;
}

/**
 * Tactile clay throwing deformation with smooth Gaussian influence & gentle tension smoothing.
 */
export function sculptCeramicProfile(
  profile: CeramicProfile,
  normY: number,
  deltaR: number,
  deltaH: number,
  tool: SculptTool
): CeramicProfile {
  const nextPoints = profile.points.map((p) => ({ ...p }));
  let nextHeight = profile.height;

  if (tool === 'height') {
    nextHeight = Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, profile.height + deltaH));
    // Subtle volume conservation when pulling taller or pressing shorter
    const radialComp = -deltaH * 0.14;
    for (let i = 1; i < nextPoints.length; i++) {
      const weight = Math.sin(nextPoints[i].t * Math.PI);
      nextPoints[i].r = clampRadius(nextPoints[i].r + radialComp * weight);
    }
    return { height: nextHeight, points: nextPoints };
  }

  if (tool === 'smooth') {
    const sigma = 0.22;
    const smoothed = nextPoints.map((p) => p.r);
    for (let i = 1; i < nextPoints.length - 1; i++) {
      const dist = nextPoints[i].t - normY;
      const influence = Math.exp(-(dist * dist) / (2 * sigma * sigma));
      const avg = (nextPoints[i - 1].r + nextPoints[i].r * 2 + nextPoints[i + 1].r) * 0.25;
      smoothed[i] = nextPoints[i].r + (avg - nextPoints[i].r) * influence * 0.42;
    }
    for (let i = 0; i < nextPoints.length; i++) {
      nextPoints[i].r = clampRadius(smoothed[i]);
    }
    return { height: nextHeight, points: nextPoints };
  }

  // Standard 'shape' push/pull throwing tool
  const sigma = 0.145;
  for (let i = 0; i < nextPoints.length; i++) {
    const dist = nextPoints[i].t - normY;
    const influence = Math.exp(-(dist * dist) / (2 * sigma * sigma));
    // Foot base has slightly higher structural resistance so vessel stays stable on wheel
    const footAnchor = i === 0 ? 0.42 : i === 1 ? 0.72 : 1.0;
    nextPoints[i].r = clampRadius(nextPoints[i].r + deltaR * influence * footAnchor);
  }

  // Gentle height response when pulling upward near upper half
  if (Math.abs(deltaH) > 0.0005) {
    nextHeight = Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, profile.height + deltaH * 0.35));
  }

  // Micro-Laplacian pass so clay walls stay organic without sharp folds
  const finalR = nextPoints.map((p) => p.r);
  for (let i = 1; i < nextPoints.length - 1; i++) {
    const avg = (nextPoints[i - 1].r + nextPoints[i + 1].r) * 0.5;
    finalR[i] = nextPoints[i].r * 0.91 + avg * 0.09;
  }
  for (let i = 0; i < nextPoints.length; i++) {
    nextPoints[i].r = clampRadius(finalR[i]);
  }

  return { height: nextHeight, points: nextPoints };
}

function clampRadius(r: number): number {
  return Math.max(MIN_RADIUS, Math.min(MAX_RADIUS, r));
}
