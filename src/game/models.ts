import * as THREE from 'three';
import type { ProceduralTextures } from './textures';

/**
 * Composite 3–12 part articulated test-bot player avatar.
 * Bottom-center pivot at y = 0 so it sits flush on floors.
 */
export function buildPlayerBot(): {
  group: THREE.Group;
  tankLiquid: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  brushArm: THREE.Group;
} {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.32,
    metalness: 0.12,
  });
  const jointMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.55,
    metalness: 0.65,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.1,
    metalness: 0.9,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.45,
  });
  const tankShellMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.45,
  });
  const tankLiquidMat = new THREE.MeshStandardMaterial({
    color: 0x4f46e5,
    emissive: 0x4f46e5,
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });

  // Legs (pivoted near hip)
  const legGeo = new THREE.BoxGeometry(0.19, 0.52, 0.22);
  const leftLeg = new THREE.Mesh(legGeo, jointMat);
  leftLeg.position.set(-0.14, 0.26, 0);
  leftLeg.castShadow = true;
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, jointMat);
  rightLeg.position.set(0.14, 0.26, 0);
  rightLeg.castShadow = true;
  group.add(rightLeg);

  // Pelvis collar
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 0.34), jointMat);
  pelvis.position.set(0, 0.56, 0);
  pelvis.castShadow = true;
  group.add(pelvis);

  // Torso chassis
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.64, 0.44), bodyMat);
  torso.position.set(0, 0.94, 0);
  torso.castShadow = true;
  group.add(torso);

  // Chest trim plate
  const chestTrim = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.16, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.6 })
  );
  chestTrim.position.set(0, 1.0, 0.22);
  group.add(chestTrim);

  // Head + visor
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.38, 0.42), bodyMat);
  head.position.set(0, 1.48, 0);
  head.castShadow = true;
  group.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.08), visorMat);
  visor.position.set(0, 1.48, 0.2);
  group.add(visor);

  // Backpack ink tank
  const tankCapTop = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 16), jointMat);
  tankCapTop.position.set(0, 1.24, -0.32);
  group.add(tankCapTop);

  const tankCapBot = tankCapTop.clone();
  tankCapBot.position.set(0, 0.72, -0.32);
  group.add(tankCapBot);

  const tankShell = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.46, 16), tankShellMat);
  tankShell.position.set(0, 0.98, -0.32);
  group.add(tankShell);

  const tankLiquid = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.42, 16), tankLiquidMat);
  tankLiquid.position.set(0, 0.98, -0.32);
  group.add(tankLiquid);

  // Paintbrush arm
  const brushArm = new THREE.Group();
  brushArm.position.set(0.4, 1.06, 0.04);
  const armBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.42), jointMat);
  armBar.position.set(0, 0, 0.2);
  armBar.castShadow = true;
  brushArm.add(armBar);

  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 0.26, 12), bodyMat);
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.set(0, 0, 0.46);
  brushArm.add(nozzle);

  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 12), tankLiquidMat);
  tip.position.set(0, 0, 0.6);
  brushArm.add(tip);

  group.add(brushArm);

  return { group, tankLiquid, leftLeg, rightLeg, brushArm };
}

/**
 * Heavy steel-banded test boulder for the Kinetic Cannon.
 */
export function buildBoulder(radius: number): THREE.Group {
  const group = new THREE.Group();

  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.78,
    metalness: 0.15,
    flatShading: true,
  });
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.32,
    metalness: 0.85,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.38,
    metalness: 0.4,
  });

  const core = new THREE.Mesh(new THREE.DodecahedronGeometry(radius, 1), coreMat);
  core.castShadow = true;
  core.receiveShadow = true;
  group.add(core);

  const ringA = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.99, radius * 0.08, 10, 28), bandMat);
  ringA.castShadow = true;
  group.add(ringA);

  const ringB = ringA.clone();
  ringB.rotation.y = Math.PI / 2;
  group.add(ringB);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, radius * 2.08, 12), accentMat);
  hub.rotation.z = Math.PI / 2;
  group.add(hub);

  return group;
}

/**
 * Fragile crystal test orb for the Zig-Zag Shaft.
 */
export function buildCrystalOrb(radius: number): THREE.Group {
  const group = new THREE.Group();

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.72,
    clearcoat: 1.0,
    ior: 1.5,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.95,
    roughness: 0.15,
  });
  const cageMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    roughness: 0.32,
    metalness: 0.88,
  });

  const shell = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 24), shellMat);
  shell.castShadow = true;
  group.add(shell);

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.48, 0), coreMat);
  group.add(core);

  const cage = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.02, radius * 0.075, 10, 24), cageMat);
  cage.rotation.x = Math.PI / 2;
  group.add(cage);

  return group;
}

/**
 * Heavy industrial counterweight crate with brass corner brackets.
 */
export function buildWeightedCrate(w: number, h: number, d: number): THREE.Group {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.56,
    metalness: 0.38,
  });
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.72,
    metalness: 0.18,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.28,
    metalness: 0.82,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const recessX = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, h * 0.62, d * 0.62), panelMat);
  group.add(recessX);
  const recessZ = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, h * 0.62, d + 0.03), panelMat);
  group.add(recessZ);

  const cornerGeo = new THREE.BoxGeometry(w * 0.22, h * 0.22, d * 0.22);
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const c = new THREE.Mesh(cornerGeo, brassMat);
        c.position.set(sx * (w * 0.42), sy * (h * 0.42), sz * (d * 0.42));
        group.add(c);
      }
    }
  }

  return group;
}

/**
 * Giant balance seesaw beam with pivot A-frame and brass axle.
 */
export function buildSeesawAssembly(
  length: number,
  width: number,
  thickness: number,
  textures: ProceduralTextures
): { base: THREE.Group; beamPivot: THREE.Group } {
  const base = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    map: textures.steelMap,
    roughness: 0.36,
    metalness: 0.78,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.28,
    metalness: 0.86,
  });
  const beamMat = new THREE.MeshStandardMaterial({
    map: textures.woodBeamMap,
    roughness: 0.62,
    metalness: 0.08,
  });

  // Ground pedestal triangle frame
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.35, width + 0.9), steelMat);
  plinth.position.set(0, -1.82, 0);
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  base.add(plinth);

  const colGeo = new THREE.BoxGeometry(0.42, 2.0, 0.36);
  for (const sz of [-1, 1]) {
    const col = new THREE.Mesh(colGeo, steelMat);
    col.position.set(0, -0.82, sz * (width * 0.5 + 0.28));
    col.castShadow = true;
    base.add(col);
  }

  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, width + 1.0, 20), brassMat);
  axle.rotation.x = Math.PI / 2;
  axle.castShadow = true;
  base.add(axle);

  const beamPivot = new THREE.Group();
  const beam = new THREE.Mesh(new THREE.BoxGeometry(length, thickness, width), beamMat);
  beam.castShadow = true;
  beam.receiveShadow = true;
  beamPivot.add(beam);

  // Steel edge rails along the beam
  const railGeo = new THREE.BoxGeometry(length + 0.08, thickness + 0.08, 0.16);
  for (const sz of [-1, 1]) {
    const rail = new THREE.Mesh(railGeo, steelMat);
    rail.position.set(0, 0, sz * (width * 0.5 + 0.04));
    rail.castShadow = true;
    beamPivot.add(rail);
  }

  // End bumper plates
  const endGeo = new THREE.BoxGeometry(0.22, thickness + 0.24, width + 0.2);
  for (const sx of [-1, 1]) {
    const end = new THREE.Mesh(endGeo, brassMat);
    end.position.set(sx * (length * 0.5), 0.06, 0);
    end.castShadow = true;
    beamPivot.add(end);
  }

  return { base, beamPivot };
}

/**
 * Overhead emitter hopper chute where boulders/orbs drop.
 */
export function buildEmitterHopper(kind: 'boulder' | 'orb' | 'crate'): THREE.Group {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.8,
  });
  const trimColor = kind === 'orb' ? 0x06b6d4 : kind === 'boulder' ? 0xf59e0b : 0x4f46e5;
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimColor,
    roughness: 0.3,
    metalness: 0.45,
    emissive: trimColor,
    emissiveIntensity: 0.25,
  });

  const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.05, 0.95, 8), metalMat);
  hood.position.set(0, 0.8, 0);
  hood.castShadow = true;
  group.add(hood);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.1, 10, 24), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.32, 0);
  group.add(collar);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.6, 12), metalMat);
  stem.position.set(0, 1.85, 0);
  group.add(stem);

  return group;
}

/**
 * Shatterable glass barrier framed in anodized steel.
 */
export function buildGlassBarrier(
  w: number,
  h: number,
  d: number,
  isSoftwareGl: boolean
): THREE.Group {
  const group = new THREE.Group();
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    roughness: 0.06,
    metalness: 0.05,
    transparent: true,
    opacity: isSoftwareGl ? 0.48 : 0.42,
    clearcoat: 1.0,
    side: THREE.DoubleSide,
  });
  const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glassMat);
  pane.castShadow = false;
  pane.receiveShadow = true;
  group.add(pane);

  // Subtle diagonal glint bars on glass
  const barMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.35,
  });
  const cross = new THREE.Mesh(new THREE.BoxGeometry(w * 0.12, h * 0.88, d + 0.03), barMat);
  cross.rotation.z = 0.25;
  group.add(cross);

  return group;
}

/**
 * Goal beacon / safe landing zone pedestal.
 */
export function buildGoalBeacon(radius: number, height: number): THREE.Group {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.38,
    metalness: 0.72,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.2,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const pad = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.08, radius * 1.2, 0.24, 28), baseMat);
  pad.position.set(0, 0.12, 0);
  pad.receiveShadow = true;
  group.add(pad);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.92, 0.09, 10, 32), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 0.26, 0);
  group.add(ring);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.86, radius * 0.86, height, 24, 1, true),
    beamMat
  );
  beam.position.set(0, height * 0.5 + 0.22, 0);
  group.add(beam);

  return group;
}

/**
 * Spike hazard bed with instanced metallic cones.
 */
export function buildSpikeBed(w: number, d: number): THREE.Group {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.6,
    metalness: 0.65,
  });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, d), baseMat);
  plate.position.set(0, 0.1, 0);
  plate.receiveShadow = true;
  group.add(plate);

  const cols = Math.max(2, Math.floor(w / 0.78));
  const rows = Math.max(2, Math.floor(d / 0.78));
  const count = cols * rows;
  const coneGeo = new THREE.ConeGeometry(0.24, 0.92, 6);
  const coneMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.25,
    roughness: 0.28,
    metalness: 0.82,
  });
  const inst = new THREE.InstancedMesh(coneGeo, coneMat, count);
  inst.castShadow = true;
  const dummy = new THREE.Object3D();
  let idx = 0;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const px = -w * 0.5 + ((i + 0.5) / cols) * w;
      const pz = -d * 0.5 + ((j + 0.5) / rows) * d;
      dummy.position.set(px, 0.66, pz);
      dummy.updateMatrix();
      inst.setMatrixAt(idx++, dummy.matrix);
    }
  }
  inst.computeBoundingSphere();
  group.add(inst);

  return group;
}
