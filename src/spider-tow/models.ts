import * as THREE from 'three';

/**
 * Composite 3–12 part industrial red & white tugboat model.
 * Forward points along +Z for intuitive yaw rotation.
 */
export function buildTugboat(): { group: THREE.Group; turret: THREE.Group } {
  const group = new THREE.Group();

  const hullRed = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.42, metalness: 0.18 });
  const hullDark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.35 });
  const deckWood = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.78, metalness: 0.05 });
  const cabinWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.1 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.1,
    metalness: 0.9,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.25,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.3, metalness: 0.85 });

  // Lower hull box + bow wedge
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.95, 3.3), hullRed);
  hull.position.set(0, 0.25, -0.15);
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 1.05, 1.35, 6), hullRed);
  bow.rotation.x = Math.PI / 2;
  bow.scale.set(1.0, 1.0, 0.62);
  bow.position.set(0, 0.28, 2.05);
  bow.castShadow = true;
  group.add(bow);

  // Dark rub rail bumper
  const rail = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.22, 3.45), hullDark);
  rail.position.set(0, 0.48, -0.15);
  group.add(rail);

  // Deck plank surface
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.1, 2.9), deckWood);
  deck.position.set(0, 0.76, -0.1);
  deck.receiveShadow = true;
  group.add(deck);

  // Rubber tire fenders on both sides
  const tireGeo = new THREE.TorusGeometry(0.24, 0.085, 8, 16);
  for (const sx of [-1, 1]) {
    for (const sz of [-0.9, 0.0, 0.9]) {
      const tire = new THREE.Mesh(tireGeo, hullDark);
      tire.rotation.y = Math.PI / 2;
      tire.position.set(sx * 1.13, 0.38, sz);
      group.add(tire);
    }
  }

  // Pilothouse cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.08, 1.35), cabinWhite);
  cabin.position.set(0, 1.32, 0.25);
  cabin.castShadow = true;
  group.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.14, 1.52), hullRed);
  roof.position.set(0, 1.9, 0.25);
  roof.castShadow = true;
  group.add(roof);

  // Wrap-around bridge windows
  const winFront = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.38, 0.12), glassMat);
  winFront.position.set(0, 1.52, 0.92);
  group.add(winFront);

  // Smokestack funnel
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.85, 14), hullDark);
  stack.position.set(-0.35, 2.28, -0.1);
  stack.castShadow = true;
  group.add(stack);

  const stackBand = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.245, 0.2, 14), brassMat);
  stackBand.position.set(-0.35, 2.45, -0.1);
  group.add(stackBand);

  // Rear twin-harpoon winch turret
  const turret = new THREE.Group();
  turret.position.set(0, 1.0, -1.05);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 0.35, 12), hullDark);
  turret.add(pedestal);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.72, 10), brassMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.22, -0.25);
  turret.add(barrel);
  group.add(turret);

  return { group, turret };
}

/**
 * Glacial floating iceberg (heavy mobile anchor).
 */
export function buildIceberg(radius: number): THREE.Group {
  const group = new THREE.Group();
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    roughness: 0.48,
    metalness: 0.08,
    flatShading: true,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.82,
    metalness: 0.02,
    flatShading: true,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.85, radius * 1.06, 1.8, 7), iceMat);
  base.position.y = 0.25;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const peak = new THREE.Mesh(new THREE.DodecahedronGeometry(radius * 0.68, 0), snowMat);
  peak.position.set(radius * 0.15, 1.15, -radius * 0.1);
  peak.scale.set(1.0, 0.9, 0.85);
  peak.castShadow = true;
  group.add(peak);

  const shard = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.42, 1.9, 5), iceMat);
  shard.position.set(-radius * 0.35, 1.05, radius * 0.2);
  shard.rotation.z = 0.22;
  shard.castShadow = true;
  group.add(shard);

  return group;
}

/**
 * Brittle breakaway ice floe with glowing crack seams.
 */
export function buildBrittleIce(radius: number): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.32,
    metalness: 0.12,
    flatShading: true,
  });
  const slab = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.95, radius, 0.65, 6), mat);
  slab.position.y = 0.1;
  slab.castShadow = true;
  slab.receiveShadow = true;
  group.add(slab);

  const crackMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
  for (let i = 0; i < 3; i++) {
    const crack = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.5, 0.08, 0.09), crackMat);
    crack.position.y = 0.44;
    crack.rotation.y = (i * Math.PI) / 3;
    group.add(crack);
  }

  return group;
}

/**
 * Stationary sea-stack rock anchor (infinite mass).
 */
export function buildSeaRock(radius: number): THREE.Group {
  const group = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.88,
    metalness: 0.08,
    flatShading: true,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.38,
    metalness: 0.72,
  });

  const main = new THREE.Mesh(new THREE.DodecahedronGeometry(radius * 0.95, 0), rockMat);
  main.scale.set(1.0, 1.35, 1.0);
  main.position.y = 0.85;
  main.castShadow = true;
  main.receiveShadow = true;
  group.add(main);

  // Brass mooring bollard ring on top so players know it's an anchor!
  const bollard = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.55, 0.12, 8, 20), ringMat);
  bollard.rotation.x = Math.PI / 2;
  bollard.position.y = 1.8;
  group.add(bollard);

  return group;
}

/**
 * Fragile glass supply crate floating on a cork pallet.
 */
export function buildSupplyCrate(radius: number): THREE.Group {
  const group = new THREE.Group();
  const palletMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.8 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x67e8f9,
    roughness: 0.1,
    metalness: 0.05,
    transparent: true,
    opacity: 0.72,
    clearcoat: 1.0,
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4, metalness: 0.25 });

  const s = radius * 1.45;
  const pallet = new THREE.Mesh(new THREE.BoxGeometry(s * 1.15, 0.26, s * 1.15), palletMat);
  pallet.position.y = 0.08;
  pallet.castShadow = true;
  group.add(pallet);

  const box = new THREE.Mesh(new THREE.BoxGeometry(s * 0.92, s * 0.92, s * 0.92), glassMat);
  box.position.y = 0.22 + s * 0.46;
  box.castShadow = true;
  group.add(box);

  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(s * 0.94, s * 0.94, s * 0.94)),
    new THREE.LineBasicMaterial({ color: 0xecfeff })
  );
  edges.position.copy(box.position);
  group.add(edges);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(s * 1.0, 0.12, s * 1.0), frameMat);
  cap.position.y = 0.22 + s * 0.92;
  group.add(cap);

  return group;
}

/**
 * Heavy amber-banded fuel drum cargo raft.
 */
export function buildFuelDrum(radius: number): THREE.Group {
  const group = new THREE.Group();
  const raftMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.55 });
  const drumMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.35,
    metalness: 0.48,
    emissive: 0xd97706,
    emissiveIntensity: 0.2,
  });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.78 });

  const raft = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.06, radius * 1.12, 0.3, 12), raftMat);
  raft.position.y = 0.08;
  raft.castShadow = true;
  group.add(raft);

  const drum = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.68, radius * 0.68, 1.45, 16), drumMat);
  drum.position.y = 0.92;
  drum.castShadow = true;
  group.add(drum);

  for (const dy of [0.5, 1.32]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.69, 0.06, 8, 18), bandMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = dy;
    group.add(band);
  }

  return group;
}

/**
 * Timber harbor dock with red-and-white striped lighthouse delivery zone.
 */
export function buildLighthouseDock(radius: number): THREE.Group {
  const group = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.38 });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
  });

  // Delivery zone buoy ring on the water
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.88, radius * 1.04, 40), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  group.add(ring);

  // Pier beside the drop circle
  const pier = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.6, 5.2), woodMat);
  pier.position.set(radius + 2.0, 0.35, 0);
  pier.castShadow = true;
  pier.receiveShadow = true;
  group.add(pier);

  // Striped lighthouse tower
  const tower = new THREE.Group();
  tower.position.set(radius + 2.6, 0.65, -1.2);
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95 - i * 0.1, 1.05 - i * 0.1, 1.15, 16),
      i % 2 === 0 ? whiteMat : redMat
    );
    seg.position.y = 0.58 + i * 1.15;
    seg.castShadow = true;
    tower.add(seg);
  }
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.72, 12), beaconMat);
  lantern.position.y = 4.9;
  tower.add(lantern);

  const dome = new THREE.Mesh(new THREE.ConeGeometry(0.66, 0.75, 12), redMat);
  dome.position.y = 5.62;
  tower.add(dome);
  group.add(tower);

  return group;
}
