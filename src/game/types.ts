export type PaintType = 'pull' | 'lowg' | 'highg' | 'repel';
export type ToolType = PaintType | 'scrub';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PaintSpec {
  id: PaintType;
  label: string;
  shortLabel: string;
  color: number;
  hex: string;
  inkCost: number;
  range: number;
  force: number;
  description: string;
  glyph: string;
}

export const PAINT_SPECS: Record<PaintType, PaintSpec> = {
  pull: {
    id: 'pull',
    label: 'Pull',
    shortLabel: 'Pull',
    color: 0x4f46e5,
    hex: '#4f46e5',
    inkCost: 12,
    range: 7.5,
    force: 22,
    description: 'Attracts to surface, or drags along stroke arrow',
    glyph: '→',
  },
  lowg: {
    id: 'lowg',
    label: 'Low-G',
    shortLabel: 'Low-G',
    color: 0x06b6d4,
    hex: '#06b6d4',
    inkCost: 10,
    range: 6.8,
    force: 0.2,
    description: 'Slow-motion buoyant glide field (0.2× gravity)',
    glyph: '△',
  },
  highg: {
    id: 'highg',
    label: 'High-G',
    shortLabel: 'High-G',
    color: 0xe11d48,
    hex: '#e11d48',
    inkCost: 14,
    range: 6.8,
    force: 3.1,
    description: 'Heavy crushing downward gravity (3.1×)',
    glyph: '▽',
  },
  repel: {
    id: 'repel',
    label: 'Bounce',
    shortLabel: 'Bounce',
    color: 0xeab308,
    hex: '#eab308',
    inkCost: 12,
    range: 3.2,
    force: 18,
    description: 'Instant launch impulse off the surface normal',
    glyph: '⇑',
  },
};

export interface SurfaceDef {
  id: string;
  center: Vec3;
  size: Vec3; // width, height, depth
  rotation?: Vec3; // euler radians
  paintable: boolean;
  material: 'concrete' | 'darkConcrete' | 'steel' | 'trim' | 'hazard';
  preferredFlow?: Vec3; // optional visual guide / click default for strip walls
  isRamp?: boolean;
  noCollide?: boolean;
}

export interface SpawnerDef {
  id: string;
  position: Vec3;
  velocity?: Vec3;
  kind: 'boulder' | 'orb' | 'crate';
  radius: number;
  mass: number;
  autoDropDelay?: number; // seconds after load/reset before first drop
  fragile?: boolean;
}

export interface GlassDef {
  id: string;
  center: Vec3;
  size: Vec3;
  breakSpeed: number;
}

export interface SeesawDef {
  id: string;
  pivot: Vec3;
  length: number; // along X
  width: number; // along Z
  thickness: number;
  maxAngle: number; // radians
  restAngle: number;
  initialAngle: number;
  damping: number;
}

export interface SpikeBedDef {
  id: string;
  center: Vec3;
  size: Vec3;
}

export interface GoalDef {
  id: string;
  position: Vec3;
  radius: number;
  height: number;
  triggerBy: 'shatter' | 'player' | 'orb' | 'any';
  label: string;
}

export interface HintPatchDef {
  position: Vec3;
  normal: Vec3;
  size: [number, number];
  flowDir?: Vec3;
  paintType: PaintType;
}

export interface CameraPreset {
  name: string;
  position: Vec3;
  target: Vec3;
}

export interface LevelDef {
  id: number;
  slug: string;
  title: string;
  subtitle: string;
  objective: string;
  dropLabel: string;
  inkBudget: number;
  allowedPaints: PaintType[];
  playerStart: Vec3;
  cameraPresets: CameraPreset[];
  surfaces: SurfaceDef[];
  spawners: SpawnerDef[];
  crates?: Array<{
    id: string;
    position: Vec3;
    size: Vec3;
    mass: number;
  }>;
  glass?: GlassDef[];
  seesaws?: SeesawDef[];
  spikes?: SpikeBedDef[];
  goal: GoalDef;
  hintPatches?: HintPatchDef[];
  boundsY: number;
  tip: string;
}

export interface HudSnapshot {
  levelIndex: number;
  levelCount: number;
  levelTitle: string;
  levelSubtitle: string;
  objective: string;
  dropLabel: string;
  inkUsed: number;
  inkBudget: number;
  patchCount: number;
  tool: ToolType;
  cleared: boolean;
  clearSummary: string;
  muted: boolean;
  cameraPresetIndex: number;
  cameraPresetName: string;
  toast: string | null;
  completedLevels: number[];
  allowedPaints: PaintType[];
  tip: string;
  webglError: string | null;
}
