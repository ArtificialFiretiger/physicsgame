export type BodyKind = 'boat' | 'iceberg' | 'brittle' | 'rock' | 'crate' | 'drum';

export interface Vec2 {
  x: number;
  z: number;
}

export interface HarborBodyDef {
  id: string;
  kind: BodyKind;
  x: number;
  z: number;
  radius: number;
  mass: number; // Infinity for rocks
  drag?: number;
  maxImpact?: number; // fragile crates shatter above this impact speed
  breakTension?: number; // brittle ice floes shatter above this tether force
  label?: string;
}

export interface WhirlpoolDef {
  id: string;
  x: number;
  z: number;
  radius: number;
  strength: number; // swirl speed
  pull: number; // inward current
  clockwise?: boolean;
}

export interface SandbarDef {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  minSpeedToCross: number; // heavy drums need slingshot momentum to glide across!
}

export interface HarborLevelDef {
  id: number;
  title: string;
  subtitle: string;
  objective: string;
  dock: { x: number; z: number; radius: number };
  arenaRadius: number;
  boatStart: { x: number; z: number; angle: number };
  bodies: HarborBodyDef[];
  whirlpools: WhirlpoolDef[];
  sandbars: SandbarDef[];
  cameraPos: { x: number; y: number; z: number };
  cameraTarget: { x: number; y: number; z: number };
  requiredCargoIds: string[];
}

export interface TetherHudInfo {
  slot: 1 | 2;
  aLabel: string;
  bLabel: string;
  tension: number; // 0..1 normalized
  slack: boolean;
}

export interface SpiderTowHudSnapshot {
  levelIndex: number;
  levelCount: number;
  levelTitle: string;
  levelSubtitle: string;
  objective: string;
  deliveredCount: number;
  requiredCount: number;
  tethers: TetherHudInfo[];
  linkMode: boolean;
  linkPendingLabel: string | null;
  winching: boolean;
  cleared: boolean;
  failed: string | null;
  muted: boolean;
  toast: string | null;
  completedLevels: number[];
  speedKnots: number;
  webglError: string | null;
}
