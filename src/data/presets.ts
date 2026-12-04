import { CeramicProfile, ProfilePoint, VesselPreset } from '../types/ceramic';

export const PROFILE_SEGMENTS = 28;

/**
 * Resamples a coarse silhouette definition into exactly PROFILE_SEGMENTS evenly spaced points
 * using smooth Catmull-Rom-like monotone interpolation so sculpting always operates on uniform rings.
 */
export function buildProfileFromKnots(
  knots: Array<[number, number]>,
  height: number
): CeramicProfile {
  const points: ProfilePoint[] = [];
  for (let i = 0; i < PROFILE_SEGMENTS; i++) {
    const t = i / (PROFILE_SEGMENTS - 1);
    const r = sampleKnotsSmooth(knots, t);
    points.push({ t, r });
  }
  return { points, height };
}

function sampleKnotsSmooth(knots: Array<[number, number]>, t: number): number {
  if (t <= knots[0][0]) return knots[0][1];
  const last = knots[knots.length - 1];
  if (t >= last[0]) return last[1];

  let idx = 0;
  for (let i = 0; i < knots.length - 1; i++) {
    if (t >= knots[i][0] && t <= knots[i + 1][0]) {
      idx = i;
      break;
    }
  }

  const p0 = knots[Math.max(0, idx - 1)];
  const p1 = knots[idx];
  const p2 = knots[idx + 1];
  const p3 = knots[Math.min(knots.length - 1, idx + 2)];

  const span = p2[0] - p1[0];
  const u = span > 0 ? (t - p1[0]) / span : 0;

  // Catmull-Rom interpolation on radius
  const u2 = u * u;
  const u3 = u2 * u;
  const r =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * u +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * u3);

  return Math.max(0.24, Math.min(1.52, r));
}

export function cloneProfile(profile: CeramicProfile): CeramicProfile {
  return {
    height: profile.height,
    points: profile.points.map((p) => ({ t: p.t, r: p.r })),
  };
}

/** Raw freshly centered clay cylinder ready to throw */
export const INITIAL_CLAY_PROFILE: CeramicProfile = buildProfileFromKnots(
  [
    [0.0, 0.72],
    [0.12, 0.78],
    [0.35, 0.84],
    [0.65, 0.80],
    [0.88, 0.72],
    [1.0, 0.68],
  ],
  2.25
);

export const VESSEL_PRESETS: VesselPreset[] = [
  {
    id: 'meiping',
    name: '梅瓶',
    dynasty: '宋 · 景德镇',
    subtitle: '小口丰肩 · 器中君子',
    description: '口小仅容梅枝，肩丰挺拔、腰腹渐收，线条刚柔并济。',
    profile: buildProfileFromKnots(
      [
        [0.0, 0.54],
        [0.15, 0.60],
        [0.38, 0.78],
        [0.64, 1.08],
        [0.80, 1.12],
        [0.91, 0.52],
        [0.95, 0.34],
        [1.0, 0.40],
      ],
      3.05
    ),
  },
  {
    id: 'yuhuchun',
    name: '玉壶春瓶',
    dynasty: '宋元 · 官窑典范',
    subtitle: '撇口细颈 · 垂腹流线',
    description: '“玉壶先春”，由撇口、束颈、鼓腹构成优雅的 S 形韵律曲线。',
    profile: buildProfileFromKnots(
      [
        [0.0, 0.62],
        [0.08, 0.58],
        [0.24, 0.94],
        [0.42, 1.04],
        [0.60, 0.72],
        [0.78, 0.42],
        [0.91, 0.48],
        [1.0, 0.78],
      ],
      2.95
    ),
  },
  {
    id: 'lianhuawan',
    name: '莲花茶盏',
    dynasty: '北宋 · 汝窑雅器',
    subtitle: '温润敞口 · 盈手可握',
    description: '深腹微弧如初绽青莲，圈足小巧稳重，尽显宋代极简风骨。',
    profile: buildProfileFromKnots(
      [
        [0.0, 0.56],
        [0.12, 0.58],
        [0.32, 0.96],
        [0.62, 1.24],
        [0.85, 1.32],
        [1.0, 1.38],
      ],
      1.68
    ),
  },
  {
    id: 'shangping',
    name: '青花赏瓶',
    dynasty: '清 · 御窑名式',
    subtitle: '撇口长颈 · 圆腹端庄',
    description: '因常绘缠枝莲寓“清廉”而闻名，腹圆颈修，最宜施青花纹饰。',
    profile: buildProfileFromKnots(
      [
        [0.0, 0.64],
        [0.12, 0.68],
        [0.32, 1.12],
        [0.50, 1.16],
        [0.65, 0.70],
        [0.78, 0.52],
        [0.92, 0.56],
        [1.0, 0.80],
      ],
      2.9
    ),
  },
  {
    id: 'huluping',
    name: '大吉葫芦瓶',
    dynasty: '明清 · 祥瑞器型',
    subtitle: '束腰双腹 · 福禄双全',
    description: '上下圆腹相连、中段柔美束腰，谐音“福禄”，极具雕塑美感。',
    profile: buildProfileFromKnots(
      [
        [0.0, 0.62],
        [0.14, 0.98],
        [0.30, 1.12],
        [0.46, 0.78],
        [0.56, 0.44],
        [0.70, 0.76],
        [0.84, 0.72],
        [0.94, 0.38],
        [1.0, 0.36],
      ],
      3.0
    ),
  },
];
