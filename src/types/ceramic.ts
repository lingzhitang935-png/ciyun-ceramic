export type CraftAct = 'sculpt' | 'paint' | 'kiln' | 'gallery';

export type SculptTool = 'shape' | 'height' | 'smooth';

export type PigmentId = 'cobalt' | 'copperRed' | 'ironBrown' | 'erase';

export type GlazeId = 'qinghua' | 'ruyao' | 'junyao' | 'jihong' | 'tenmoku';

export type KilnAtmosphere = 'oxidizing' | 'reducing';

export type KilnStageStep = 'glaze' | 'firing' | 'ready';

export type LightingPresetId = 'museum' | 'daylight' | 'candle';

export type MotifId = 'fretwork' | 'lotus' | 'waves' | 'plum' | 'clouds';

export type MotifBand = 'neck' | 'belly' | 'foot';

export interface ProfilePoint {
  /** Normalized height from base (0) to rim (1) */
  t: number;
  /** Radius in Three.js world units (recommended range 0.24 - 1.55) */
  r: number;
}

export interface CeramicProfile {
  /** Ordered control points from bottom (t=0) to top rim (t=1) */
  points: ProfilePoint[];
  /** Overall height in Three.js world units (recommended range 1.3 - 3.6) */
  height: number;
}

export interface VesselPreset {
  id: string;
  name: string;
  dynasty: string;
  subtitle: string;
  description: string;
  profile: CeramicProfile;
}

export interface PigmentDefinition {
  id: PigmentId;
  name: string;
  sublabel: string;
  /** Muted raw mineral pigment color on unfired bisque */
  rawColor: string;
  /** Vibrant transformed color after 1280°C kiln firing */
  firedColor: string;
  swatchColor: string;
}

export interface GlazeDefinition {
  id: GlazeId;
  name: string;
  origin: string;
  poem: string;
  description: string;
  /** Primary fired glaze color */
  baseColor: string;
  /** Secondary pooling / transmutation tint (e.g. Jun purple-crimson or Tenmoku halo) */
  secondaryColor: string;
  /** Rim thinning clay-brown reveal tint (紫口铁足 / 灯草口) */
  rimColor: string;
  /** PBR properties after firing */
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  /** Whether the glaze produces animated Song-dynasty crackle (开片) */
  hasCrackle: boolean;
  crackleColor?: string;
  crackleGoldTint?: string;
  /** Ideal peak firing temperature in Celsius */
  targetTemp: number;
  /** Preview gradient for UI cards */
  swatchGradient: string;
}

export interface KilnState {
  /** Current sub-step inside Act 3: glaze selection -> sealed kiln firing -> ready to open */
  step: KilnStageStep;
  /** Current kiln chamber temperature in Celsius (25 - 1340) */
  temperature: number;
  /** Firing maturity progress (0 - 1) */
  maturity: number;
  /** Peak temperature reached during firing */
  peakTemperature: number;
  /** Whether bellows is currently actively stoking */
  isStoking: boolean;
  /** Whether auto-firing mode is enabled */
  autoFiring: boolean;
  /** Whether firing reached completion and kiln can be opened */
  isFired: boolean;
  /** Kiln atmosphere: oxidizing (明火氧化) vs reducing (闷火还原) */
  atmosphere: KilnAtmosphere;
  /** Number of pine wood bundles thrown into the firebox */
  pineLogsAdded: number;
  /** Kiln firing stage label */
  phaseName: string;
  /** Traditional master's flame-color reading ("观火色辨窑温") */
  flameColorName: string;
  /** Latest "火照" (clay test-ring) inspection reading */
  fireCheckNote: string | null;
}

export interface PaintSettings {
  pigment: PigmentId;
  brushSize: number;
  wetness: number;
  /** When true, vessel slowly spins so holding the brush draws a continuous ring */
  wheelSpinPaint: boolean;
  /** When true, left drag orbits camera instead of painting */
  orbitMode: boolean;
}

export interface GallerySettings {
  lighting: LightingPresetId;
  autoRotate: boolean;
  inspectBase: boolean;
  sealText: string;
  /** Normalized crackle reveal animation progress (0 - 1) */
  crackleProgress: number;
}

export interface CeramicArtworkSnapshot {
  id: string;
  createdAt: string;
  title: string;
  profile: CeramicProfile;
  glazeId: GlazeId;
  peakTemperature: number;
  sealText: string;
  /** Data URL of the offscreen paint canvas (1024x512) */
  paintDataUrl: string;
  /** Optional rendered thumbnail PNG Data URL */
  thumbnailDataUrl?: string;
}

/**
 * Clean Audio Event Contract for Codex Phase 2 (Web Audio API procedural synthesis).
 * Antigravity emits these semantic craft events from the 3D stage and UI controls.
 */
export interface CeramicAudioAdapter {
  /** Called continuously while wheel rotates; speed in rad/s */
  setWheelSpin(speed: number, isSculpting: boolean): void;
  /** Triggered when fingers deform wet clay */
  onClayDeform(intensity: number, normalizedHeight: number): void;
  /** Triggered while brush strokes across dry bisque */
  onBrushStroke(intensity: number, wetness: number): void;
  /** Triggered when stamping a traditional motif ring */
  onMotifStamp(motifId: MotifId): void;
  /** Called continuously during kiln firing */
  setKilnAmbience(temperature: number, isStoking: boolean): void;
  /** Triggered when a pine wood bundle is thrown into the kiln firebox */
  onPineLogBurst(): void;
  /** Triggered each time a crackle vein snaps open during cooling */
  onCracklePop(intensity: number): void;
  /** Triggered when user taps/knocks on the finished porcelain in Gallery act */
  onPorcelainTap(normalizedHeight: number, radius: number): void;
  /** Mute / unmute or release AudioContext */
  setMuted(muted: boolean): void;
  dispose(): void;
}

/**
 * Clean History Contract for Codex Phase 2 (Undo/Redo stack across sculpting & painting).
 */
export interface PaintLayerSnapshot {
  cobalt: ImageData;
  copperRed: ImageData;
  ironBrown: ImageData;
}

export interface CeramicHistoryEntry {
  act: CraftAct;
  profile: CeramicProfile;
  paintLayers?: PaintLayerSnapshot;
  timestamp: number;
}

export interface CeramicHistoryAdapter {
  push(entry: CeramicHistoryEntry): void;
  undo(): CeramicHistoryEntry | null;
  redo(): CeramicHistoryEntry | null;
  canUndo(): boolean;
  canRedo(): boolean;
  clear(): void;
}

/**
 * Clean Persistence & Export Contract for Codex Phase 2 (IndexedDB Gallery & Museum Poster Export).
 */
export interface CeramicStorageAdapter {
  saveArtwork(snapshot: CeramicArtworkSnapshot): Promise<void>;
  listArtworks(): Promise<CeramicArtworkSnapshot[]>;
  deleteArtwork(id: string): Promise<void>;
  exportSnapshotPng(canvas: HTMLCanvasElement, meta: {
    title: string;
    glazeName: string;
    sealText: string;
    peakTemp: number;
  }): void;
}
