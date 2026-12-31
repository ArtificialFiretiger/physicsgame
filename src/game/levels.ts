import type { LevelDef } from './types';

export const LEVELS: LevelDef[] = [
  {
    id: 1,
    slug: 'kinetic-cannon',
    title: 'Chamber 01',
    subtitle: 'Kinetic Cannon',
    objective: 'Paint a horizontal strip along the back wall to launch the boulder through the glass barrier.',
    dropLabel: 'Drop Boulder',
    inkBudget: 100,
    allowedPaints: ['pull', 'lowg', 'highg', 'repel'],
    playerStart: { x: -10.2, y: 0.05, z: 3.1 },
    boundsY: -12,
    tip: 'Click or drag rightward on the white back wall to paint a directional strip, then press F to drop.',
    cameraPresets: [
      {
        name: 'Overview',
        position: { x: 0.5, y: 7.4, z: 19.5 },
        target: { x: 0.5, y: 2.5, z: 0 },
      },
      {
        name: 'Side',
        position: { x: 1.0, y: 3.4, z: 14.5 },
        target: { x: 1.0, y: 2.6, z: -0.5 },
      },
      {
        name: 'Target',
        position: { x: 16.5, y: 6.8, z: 11.5 },
        target: { x: 5.5, y: 2.8, z: 0 },
      },
    ],
    surfaces: [
      // Main concrete runway floor
      {
        id: 'floor-main',
        center: { x: -3.5, y: -0.5, z: 0 },
        size: { x: 20, y: 1, z: 10 },
        paintable: true,
        material: 'concrete',
      },
      // Left stop bumper
      {
        id: 'left-stop',
        center: { x: -13.2, y: 2.5, z: 0 },
        size: { x: 0.8, y: 6, z: 10 },
        paintable: false,
        material: 'darkConcrete',
      },
      // Long paintable back guide wall behind the runway (guides boulder into ramp)
      {
        id: 'guide-wall',
        center: { x: -3.2, y: 3.6, z: -2.6 },
        size: { x: 18.6, y: 7.2, z: 0.8 },
        paintable: true,
        material: 'concrete',
        preferredFlow: { x: 1, y: 0.08, z: 0 },
      },
      // Upper architectural trim beam
      {
        id: 'guide-trim',
        center: { x: -3.2, y: 7.45, z: -2.6 },
        size: { x: 19.2, y: 0.55, z: 1.1 },
        paintable: false,
        material: 'steel',
      },
      // Subtle floor runway guide stripe
      {
        id: 'hazard-strip',
        center: { x: -3.2, y: 0.01, z: 0 },
        size: { x: 15, y: 0.04, z: 2.2 },
        paintable: false,
        material: 'hazard',
        noCollide: true,
      },
      // Launch ramp leading right toward the glass barrier
      {
        id: 'launch-ramp',
        center: { x: 3.1, y: 0.72, z: 0 },
        size: { x: 4.8, y: 0.55, z: 4.4 },
        rotation: { x: 0, y: 0, z: 0.36 },
        paintable: true,
        material: 'steel',
        isRamp: true,
        preferredFlow: { x: 0.94, y: 0.34, z: 0 },
      },
      // Ramp support wedge block
      {
        id: 'ramp-support',
        center: { x: 4.6, y: 0.25, z: 0 },
        size: { x: 2.0, y: 0.5, z: 4.2 },
        paintable: false,
        material: 'darkConcrete',
      },
      // Distant pedestal supporting the glass barrier & target zone
      {
        id: 'target-pedestal',
        center: { x: 11.4, y: 0.0, z: 0 },
        size: { x: 6.4, y: 1.8, z: 7.4 },
        paintable: false,
        material: 'darkConcrete',
      },
      // Back wall framing behind target pedestal
      {
        id: 'target-backwall',
        center: { x: 14.3, y: 3.8, z: 0 },
        size: { x: 0.8, y: 7.8, z: 7.6 },
        paintable: false,
        material: 'darkConcrete',
      },
      // Upper steel frame over glass
      {
        id: 'glass-frame-top',
        center: { x: 10.6, y: 5.75, z: 0 },
        size: { x: 0.9, y: 0.55, z: 5.4 },
        paintable: false,
        material: 'steel',
      },
    ],
    spawners: [
      {
        id: 'boulder-drop',
        position: { x: -8.6, y: 5.6, z: 0 },
        velocity: { x: 0.5, y: 0, z: 0 },
        kind: 'boulder',
        radius: 0.72,
        mass: 4.0,
        autoDropDelay: 0.9,
      },
    ],
    glass: [
      {
        id: 'barrier-glass',
        center: { x: 10.6, y: 3.2, z: 0 },
        size: { x: 0.42, y: 4.6, z: 4.6 },
        breakSpeed: 7.2,
      },
    ],
    goal: {
      id: 'goal-1',
      position: { x: 12.2, y: 0.9, z: 0 },
      radius: 1.45,
      height: 4.2,
      triggerBy: 'shatter',
      label: 'Shatter the glass barrier',
    },
    hintPatches: [
      {
        position: { x: -6.2, y: 1.8, z: -2.18 },
        normal: { x: 0, y: 0, z: 1 },
        size: [3.2, 2.2],
        flowDir: { x: 1, y: 0.08, z: 0 },
        paintType: 'pull',
      },
      {
        position: { x: -2.4, y: 1.8, z: -2.18 },
        normal: { x: 0, y: 0, z: 1 },
        size: [3.2, 2.2],
        flowDir: { x: 1, y: 0.08, z: 0 },
        paintType: 'pull',
      },
      {
        position: { x: 1.4, y: 1.8, z: -2.18 },
        normal: { x: 0, y: 0, z: 1 },
        size: [3.2, 2.2],
        flowDir: { x: 1, y: 0.08, z: 0 },
        paintType: 'pull',
      },
    ],
  },

  {
    id: 2,
    slug: 'counterweight-seesaw',
    title: 'Chamber 02',
    subtitle: 'Counterweight Seesaw',
    objective: 'Paint the ceiling above the heavy crates with Pull to lift them off the beam, then cross to the beacon.',
    dropLabel: 'Drop Crate',
    inkBudget: 90,
    allowedPaints: ['pull', 'lowg', 'highg', 'repel'],
    playerStart: { x: -8.6, y: 1.85, z: 0 },
    boundsY: -12,
    tip: 'Paint the white ceiling above the right crates with Pull (1). Once they lift, walk right (D) across the bridge.',
    cameraPresets: [
      {
        name: 'Overview',
        position: { x: 0, y: 6.2, z: 20.5 },
        target: { x: 0, y: 3.1, z: 0 },
      },
      {
        name: 'Ceiling',
        position: { x: 5.5, y: 3.4, z: 15.5 },
        target: { x: 3.2, y: 5.0, z: 0 },
      },
      {
        name: 'Bridge',
        position: { x: -13.5, y: 5.0, z: 5.5 },
        target: { x: 2.0, y: 2.0, z: 0 },
      },
    ],
    surfaces: [
      // Lower pit floor for visual grounding
      {
        id: 'pit-floor',
        center: { x: 0, y: -0.6, z: 0 },
        size: { x: 26, y: 0.8, z: 12 },
        paintable: false,
        material: 'darkConcrete',
      },
      // Left starting balcony (flush with level seesaw top y = 1.82)
      {
        id: 'left-platform',
        center: { x: -9.2, y: 0.8, z: 0 },
        size: { x: 6.6, y: 2.0, z: 5.2 },
        paintable: true,
        material: 'concrete',
      },
      // Right goal balcony (flush with level seesaw top y = 1.82)
      {
        id: 'right-platform',
        center: { x: 9.2, y: 0.8, z: 0 },
        size: { x: 6.6, y: 2.0, z: 5.2 },
        paintable: true,
        material: 'concrete',
      },
      // Back wall frame
      {
        id: 'back-wall',
        center: { x: 0, y: 4.0, z: -4.2 },
        size: { x: 25, y: 8.8, z: 0.8 },
        paintable: false,
        material: 'darkConcrete',
      },
      // Overhead paintable ceiling directly above the weighted right arm!
      {
        id: 'ceiling-right',
        center: { x: 3.6, y: 7.6, z: 0 },
        size: { x: 7.8, y: 0.8, z: 5.6 },
        paintable: true,
        material: 'concrete',
      },
      // Overhead support pillars
      {
        id: 'pillar-r',
        center: { x: 7.8, y: 4.7, z: -3.2 },
        size: { x: 0.7, y: 6.4, z: 0.9 },
        paintable: false,
        material: 'steel',
      },
      {
        id: 'pillar-l',
        center: { x: -0.6, y: 4.7, z: -3.2 },
        size: { x: 0.7, y: 6.4, z: 0.9 },
        paintable: false,
        material: 'steel',
      },
    ],
    seesaws: [
      {
        id: 'main-seesaw',
        pivot: { x: 0, y: 1.6, z: 0 },
        length: 11.4,
        width: 3.4,
        thickness: 0.44,
        maxAngle: 0.25,
        restAngle: 0.0,
        initialAngle: -0.24,
        damping: 3.2,
      },
    ],
    crates: [
      { id: 'crate-1', position: { x: 3.2, y: 2.35, z: 0 }, size: { x: 1.35, y: 1.35, z: 1.35 }, mass: 5.0 },
      { id: 'crate-2', position: { x: 4.75, y: 2.15, z: 0.1 }, size: { x: 1.25, y: 1.25, z: 1.25 }, mass: 4.5 },
    ],
    spawners: [
      {
        id: 'extra-crate',
        position: { x: -4.2, y: 5.8, z: 0 },
        kind: 'crate',
        radius: 0.65,
        mass: 4.0,
      },
    ],
    goal: {
      id: 'goal-2',
      position: { x: 9.2, y: 1.8, z: 0 },
      radius: 1.5,
      height: 4.0,
      triggerBy: 'player',
      label: 'Cross the leveled bridge',
    },
    hintPatches: [
      {
        position: { x: 3.6, y: 7.18, z: 0 },
        normal: { x: 0, y: -1, z: 0 },
        size: [3.8, 3.2],
        paintType: 'pull',
      },
    ],
  },

  {
    id: 3,
    slug: 'zigzag-shaft',
    title: 'Chamber 03',
    subtitle: 'Zig-Zag Shaft',
    objective: 'Paint opposing shaft walls to curve the fragile crystal orb around the spike shelves into the green beacon.',
    dropLabel: 'Drop Orb',
    inkBudget: 100,
    allowedPaints: ['pull', 'lowg', 'highg', 'repel'],
    playerStart: { x: -2.6, y: 0.05, z: 4.4 },
    boundsY: -10,
    tip: 'Paint Pull on the right wall near the top, Pull on the left wall lower down, and Low-G to soften the fall.',
    cameraPresets: [
      {
        name: 'Front',
        position: { x: 0, y: 7.6, z: 22.5 },
        target: { x: 0, y: 7.0, z: 0 },
      },
      {
        name: 'Upper',
        position: { x: 3.2, y: 12.2, z: 16.5 },
        target: { x: 0, y: 8.6, z: 0 },
      },
      {
        name: 'Floor',
        position: { x: -1.5, y: 3.5, z: 14.5 },
        target: { x: 0, y: 2.0, z: 0 },
      },
    ],
    surfaces: [
      // Base floor
      {
        id: 'shaft-floor',
        center: { x: 0, y: -0.5, z: 0 },
        size: { x: 11.4, y: 1, z: 12 },
        paintable: true,
        material: 'concrete',
      },
      // Shaft back wall
      {
        id: 'shaft-back',
        center: { x: 0, y: 7.6, z: -2.8 },
        size: { x: 10.6, y: 16.2, z: 0.8 },
        paintable: false,
        material: 'darkConcrete',
      },
      // Left opposing paintable wall
      {
        id: 'wall-left',
        center: { x: -4.85, y: 7.6, z: 0 },
        size: { x: 0.9, y: 15.8, z: 5.2 },
        paintable: true,
        material: 'concrete',
      },
      // Right opposing paintable wall
      {
        id: 'wall-right',
        center: { x: 4.85, y: 7.6, z: 0 },
        size: { x: 0.9, y: 15.8, z: 5.2 },
        paintable: true,
        material: 'concrete',
      },
      // Upper-left baffle shelf (orb drops right toward it — must curve right!)
      {
        id: 'baffle-left',
        center: { x: -2.25, y: 9.4, z: 0 },
        size: { x: 4.2, y: 0.55, z: 4.6 },
        paintable: false,
        material: 'steel',
      },
      // Mid-right baffle shelf (must curve back left!)
      {
        id: 'baffle-right',
        center: { x: 2.25, y: 4.9, z: 0 },
        size: { x: 4.2, y: 0.55, z: 4.6 },
        paintable: false,
        material: 'steel',
      },
      // Top frame lintel
      {
        id: 'lintel-top',
        center: { x: 0, y: 15.6, z: 0 },
        size: { x: 11.2, y: 0.8, z: 5.6 },
        paintable: false,
        material: 'steel',
      },
    ],
    spikes: [
      { id: 'spike-upper', center: { x: -2.25, y: 9.68, z: 0 }, size: { x: 3.8, y: 0.2, z: 3.8 } },
      { id: 'spike-mid', center: { x: 2.25, y: 5.18, z: 0 }, size: { x: 3.8, y: 0.2, z: 3.8 } },
      { id: 'spike-floor', center: { x: 1.8, y: 0.0, z: 0 }, size: { x: 4.8, y: 0.2, z: 4.2 } },
    ],
    spawners: [
      {
        id: 'orb-drop',
        position: { x: -1.8, y: 13.8, z: 0 },
        kind: 'orb',
        radius: 0.62,
        mass: 1.8,
        fragile: true,
        autoDropDelay: 1.1,
      },
    ],
    goal: {
      id: 'goal-3',
      position: { x: -2.4, y: 0.0, z: 0 },
      radius: 1.55,
      height: 3.2,
      triggerBy: 'orb',
      label: 'Deliver the crystal orb safely',
    },
    hintPatches: [
      {
        position: { x: 4.38, y: 11.8, z: 0 },
        normal: { x: -1, y: 0, z: 0 },
        size: [2.8, 3.0],
        paintType: 'pull',
      },
      {
        position: { x: -4.38, y: 6.4, z: 0 },
        normal: { x: 1, y: 0, z: 0 },
        size: [2.8, 3.0],
        paintType: 'pull',
      },
    ],
  },

  {
    id: 4,
    slug: 'gravity-lab',
    title: 'Chamber 04',
    subtitle: 'Gravity Lab',
    objective: 'Experiment with all four paints — launch, float, crush, and redirect across the full test arena.',
    dropLabel: 'Drop Sphere',
    inkBudget: 240,
    allowedPaints: ['pull', 'lowg', 'highg', 'repel'],
    playerStart: { x: -10.5, y: 0.05, z: 3.5 },
    boundsY: -14,
    tip: 'Combine Bounce (4) on floors, Pull (1) on walls/ceiling, Low-G (2) to glide, and High-G (3) to slam crates.',
    cameraPresets: [
      {
        name: 'Wide',
        position: { x: 0, y: 10.5, z: 24.5 },
        target: { x: 0, y: 3.0, z: 0 },
      },
      {
        name: 'Side',
        position: { x: 18, y: 7.5, z: 14 },
        target: { x: 0, y: 2.8, z: 0 },
      },
    ],
    surfaces: [
      {
        id: 'arena-floor',
        center: { x: 0, y: -0.5, z: 0 },
        size: { x: 28, y: 1, z: 14 },
        paintable: true,
        material: 'concrete',
      },
      {
        id: 'arena-back',
        center: { x: 0, y: 4.5, z: -5.4 },
        size: { x: 28, y: 10, z: 0.8 },
        paintable: true,
        material: 'concrete',
        preferredFlow: { x: 1, y: 0.15, z: 0 },
      },
      {
        id: 'arena-ceiling',
        center: { x: 0, y: 9.8, z: 0 },
        size: { x: 16, y: 0.7, z: 9.0 },
        paintable: true,
        material: 'concrete',
      },
      {
        id: 'arena-left',
        center: { x: -13.6, y: 4.5, z: 0 },
        size: { x: 0.8, y: 10, z: 12 },
        paintable: true,
        material: 'concrete',
      },
      {
        id: 'arena-right',
        center: { x: 13.6, y: 4.5, z: 0 },
        size: { x: 0.8, y: 10, z: 12 },
        paintable: true,
        material: 'concrete',
      },
      {
        id: 'lab-ramp',
        center: { x: -4.2, y: 0.9, z: 0 },
        size: { x: 5.0, y: 0.55, z: 4.2 },
        rotation: { x: 0, y: 0, z: 0.34 },
        paintable: true,
        material: 'steel',
        isRamp: true,
        preferredFlow: { x: 0.94, y: 0.33, z: 0 },
      },
      {
        id: 'lab-platform',
        center: { x: 9.2, y: 2.0, z: 0 },
        size: { x: 6.4, y: 0.6, z: 5.2 },
        paintable: true,
        material: 'concrete',
      },
    ],
    seesaws: [
      {
        id: 'lab-seesaw',
        pivot: { x: 2.0, y: 1.5, z: 0 },
        length: 7.4,
        width: 3.0,
        thickness: 0.38,
        maxAngle: 0.28,
        restAngle: 0,
        initialAngle: -0.18,
        damping: 3.0,
      },
    ],
    crates: [
      { id: 'lab-crate-1', position: { x: 4.2, y: 2.4, z: 0 }, size: { x: 1.2, y: 1.2, z: 1.2 }, mass: 3.8 },
    ],
    glass: [
      {
        id: 'lab-glass',
        center: { x: 7.0, y: 4.1, z: 0 },
        size: { x: 0.4, y: 3.8, z: 4.4 },
        breakSpeed: 6.5,
      },
    ],
    spawners: [
      {
        id: 'lab-boulder',
        position: { x: -9.5, y: 6.2, z: 0 },
        velocity: { x: 1.2, y: 0, z: 0 },
        kind: 'boulder',
        radius: 0.68,
        mass: 3.6,
        autoDropDelay: 1.0,
      },
    ],
    goal: {
      id: 'goal-4',
      position: { x: 10.6, y: 2.3, z: 0 },
      radius: 1.45,
      height: 3.6,
      triggerBy: 'any',
      label: 'Test any paint combination',
    },
  },
];
