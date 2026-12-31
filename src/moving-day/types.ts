export type CargoKind = 'aquarium' | 'cabinet' | 'clock' | 'sculpture';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface CargoDef {
  id: string;
  kind: CargoKind;
  name: string;
  x: number;
  z: number;
  baseWeight: number; // kg
  value: number; // $
  width: number;
  height: number;
  depth: number;
}

export interface FloorTileDef {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  kind: 'solid' | 'weak' | 'floating' | 'elevator' | 'glass';
  maxStress?: number; // collapse threshold
  weightLimit?: number; // elevator alarm threshold
}

export interface WallDef {
  id: string;
  x: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  style?: 'plaster' | 'marble' | 'wood' | 'glass';
}

export interface PropDef {
  id: string;
  kind: 'vase' | 'pedestal' | 'sawhorse';
  x: number;
  z: number;
}

export interface MovingLevelDef {
  id: number;
  title: string;
  subtitle: string;
  objective: string;
  floorTone: number;
  bgTone: number;
  playerStart: { x: number; z: number };
  truck: { x: number; z: number; width: number; depth: number };
  floors: FloorTileDef[];
  walls: WallDef[];
  cargo: CargoDef[];
  props: PropDef[];
  cameraOffset: Vec3;
}

export interface MovingHudSnapshot {
  levelIndex: number;
  levelCount: number;
  levelTitle: string;
  levelSubtitle: string;
  objective: string;
  cashEarned: number;
  damageCost: number;
  deliveredCount: number;
  totalCargo: number;
  carryingName: string | null;
  carryingKind: CargoKind | null;
  stamina: number; // 0..1
  comOffset: number; // -1..1 (left..right tilt risk)
  tiltDeg: number; // degrees
  waterLevel: number; // 0..1 for aquarium
  drawerExtension: number; // 0..1 for cabinet
  cargoIntegrity: number; // 0..1
  partnerHelping: boolean;
  elevatorWarning: boolean;
  elapsedSec: number;
  toast: string | null;
  cleared: boolean;
  muted: boolean;
  completedLevels: number[];
  webglError: string | null;
}
