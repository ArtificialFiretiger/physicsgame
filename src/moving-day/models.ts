import * as THREE from 'three';

/**
 * Blue-overalls moving crew worker (composite 3–12 part articulated figure).
 */
export function buildMover(hatColor = 0xf59e0b): {
  group: THREE.Group;
  arms: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
} {
  const group = new THREE.Group();
  const overallsMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.72 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.65 });
  const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.38, metalness: 0.1 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85 });

  const legGeo = new THREE.BoxGeometry(0.24, 0.56, 0.24);
  const leftLeg = new THREE.Mesh(legGeo, overallsMat);
  leftLeg.position.set(-0.16, 0.28, 0);
  leftLeg.castShadow = true;
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, overallsMat);
  rightLeg.position.set(0.16, 0.28, 0);
  rightLeg.castShadow = true;
  group.add(rightLeg);

  const bootGeo = new THREE.BoxGeometry(0.25, 0.12, 0.32);
  for (const sx of [-0.16, 0.16]) {
    const b = new THREE.Mesh(bootGeo, bootMat);
    b.position.set(sx, 0.06, 0.05);
    group.add(b);
  }

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.42), overallsMat);
  torso.position.set(0, 0.9, 0);
  torso.castShadow = true;
  group.add(torso);

  const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.26, 0.44), shirtMat);
  shirt.position.set(0, 1.12, 0);
  group.add(shirt);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 16), skinMat);
  head.position.set(0, 1.54, 0);
  head.castShadow = true;
  group.add(head);

  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hatMat);
  cap.position.set(0, 1.6, 0);
  group.add(cap);

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.05, 16), hatMat);
  brim.position.set(0, 1.62, 0.05);
  group.add(brim);

  const arms = new THREE.Group();
  arms.position.set(0, 1.1, 0.12);
  const armGeo = new THREE.BoxGeometry(0.18, 0.18, 0.62);
  for (const sx of [-0.42, 0.42]) {
    const arm = new THREE.Mesh(armGeo, shirtMat);
    arm.position.set(sx, 0, 0.28);
    arm.castShadow = true;
    arms.add(arm);
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), hatMat);
    glove.position.set(sx, 0, 0.6);
    arms.add(glove);
  }
  group.add(arms);

  return { group, arms, leftLeg, rightLeg };
}

/**
 * Diegetic bubble-level Center of Mass indicator strapped onto every cargo item.
 */
function buildBubbleLevel(width: number, yPos: number, zPos: number): {
  levelGroup: THREE.Group;
  bubble: THREE.Mesh;
} {
  const levelGroup = new THREE.Group();
  levelGroup.position.set(0, yPos, zPos);

  const housing = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.16, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 })
  );
  levelGroup.add(housing);

  const tube = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.12, 0.09, 0.16),
    new THREE.MeshBasicMaterial({ color: 0xdcfce7, transparent: true, opacity: 0.9 })
  );
  levelGroup.add(tube);

  const bubble = new THREE.Mesh(
    new THREE.SphereGeometry(0.068, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0x10b981 })
  );
  levelGroup.add(bubble);

  return { levelGroup, bubble };
}

export interface CargoVisual {
  group: THREE.Group;
  bubble: THREE.Mesh;
  waterMesh?: THREE.Mesh;
  drawers?: THREE.Mesh[];
  pendulum?: THREE.Group;
}

export function buildCargoModel(
  kind: 'aquarium' | 'cabinet' | 'clock' | 'sculpture',
  w: number,
  h: number,
  d: number
): CargoVisual {
  const group = new THREE.Group();

  if (kind === 'aquarium') {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.72 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      roughness: 0.08,
      transparent: true,
      opacity: 0.36,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), frameMat);
    base.position.y = 0.07;
    base.castShadow = true;
    group.add(base);

    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 0.25,
      roughness: 0.14,
      transparent: true,
      opacity: 0.74,
    });
    const waterMesh = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, h * 0.56, d - 0.12), waterMat);
    waterMesh.position.y = h * 0.34;
    group.add(waterMesh);

    const fish = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.32, 6),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35 })
    );
    fish.rotation.z = Math.PI / 2;
    waterMesh.add(fish);

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glassMat);
    shell.position.y = h * 0.5;
    shell.renderOrder = 2;
    group.add(shell);

    const rim = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)),
      new THREE.LineBasicMaterial({ color: 0x334155 })
    );
    rim.position.y = h * 0.5;
    group.add(rim);

    const { levelGroup, bubble } = buildBubbleLevel(w * 0.72, h + 0.14, d * 0.48);
    group.add(levelGroup);
    return { group, bubble, waterMesh };
  }

  if (kind === 'cabinet') {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.44, metalness: 0.65 });
    const drawerMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.58 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.85 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), steelMat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const drawers: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const dr = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.84, h * 0.26, d * 0.9),
        drawerMat
      );
      dr.position.set(0, h * (0.2 + i * 0.3), 0.08);
      dr.castShadow = true;
      const handle = new THREE.Mesh(new THREE.BoxGeometry(w * 0.34, 0.06, 0.08), brassMat);
      handle.position.set(0, 0, d * 0.48);
      dr.add(handle);
      group.add(dr);
      drawers.push(dr);
    }

    const { levelGroup, bubble } = buildBubbleLevel(w * 0.85, h + 0.14, d * 0.5);
    group.add(levelGroup);
    return { group, bubble, drawers };
  }

  if (kind === 'clock') {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.55, metalness: 0.1 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.62 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.24, metalness: 0.9 });
    const faceMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.4 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(w * 1.15, h * 0.24, d * 1.15), darkMat);
    base.position.y = h * 0.12;
    base.castShadow = true;
    group.add(base);

    const column = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.56, d * 0.92), woodMat);
    column.position.y = h * 0.52;
    column.castShadow = true;
    group.add(column);

    const head = new THREE.Mesh(new THREE.BoxGeometry(w * 1.12, h * 0.26, d * 1.12), darkMat);
    head.position.y = h * 0.9;
    head.castShadow = true;
    group.add(head);

    const dial = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.36, w * 0.36, 0.08, 20), faceMat);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0, h * 0.9, d * 0.58);
    group.add(dial);

    // Swinging visible brass pendulum
    const pendulum = new THREE.Group();
    pendulum.position.set(0, h * 0.72, d * 0.48);
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.05, h * 0.44, 0.05), brassMat);
    rod.position.y = -h * 0.22;
    pendulum.add(rod);
    const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 16), brassMat);
    bob.rotation.x = Math.PI / 2;
    bob.position.y = -h * 0.44;
    pendulum.add(bob);
    group.add(pendulum);

    const { levelGroup, bubble } = buildBubbleLevel(w * 1.05, h + 0.16, d * 0.55);
    group.add(levelGroup);
    return { group, bubble, pendulum };
  }

  // Fragile glass sculpture / potted cactus
  const potMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.72 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xa78bfa,
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.78,
    clearcoat: 1.0,
  });
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.42, w * 0.3, h * 0.36, 12), potMat);
  pot.position.y = h * 0.18;
  pot.castShadow = true;
  group.add(pot);

  const art = new THREE.Mesh(new THREE.TorusKnotGeometry(w * 0.28, 0.085, 48, 10), glassMat);
  art.position.y = h * 0.66;
  art.castShadow = true;
  group.add(art);

  const { levelGroup, bubble } = buildBubbleLevel(w * 0.9, h + 0.14, d * 0.4);
  group.add(levelGroup);
  return { group, bubble };
}

/**
 * Bright yellow moving truck box with steel ramp at the goal.
 */
export function buildMovingTruck(width: number, depth: number): THREE.Group {
  const group = new THREE.Group();
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.38, metalness: 0.15 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.75 });
  const interiorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const greenMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Loading bay floor pad (goal zone)
  const bay = new THREE.Mesh(new THREE.BoxGeometry(width, 0.14, depth), steelMat);
  bay.position.y = 0.07;
  bay.receiveShadow = true;
  group.add(bay);

  const zone = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.92, depth * 0.92), greenMat);
  zone.rotation.x = -Math.PI / 2;
  zone.position.y = 0.16;
  group.add(zone);

  // Back & side cargo box walls
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.8, depth + 0.4), yellowMat);
  back.position.set(width * 0.5 + 0.2, 1.9, 0);
  back.castShadow = true;
  group.add(back);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 0.6, 0.35, depth + 0.5), yellowMat);
  roof.position.set(0.1, 3.75, 0);
  roof.castShadow = true;
  group.add(roof);

  for (const sz of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 3.6, 0.28), yellowMat);
    side.position.set(0.1, 1.85, sz * (depth * 0.5 + 0.14));
    side.castShadow = true;
    group.add(side);
  }

  // Cab forward on +X
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.7, depth * 0.85), yellowMat);
  cab.position.set(width * 0.5 + 1.75, 1.45, 0);
  cab.castShadow = true;
  group.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, depth * 0.72), interiorMat);
  windshield.position.set(width * 0.5 + 3.06, 2.0, 0);
  group.add(windshield);

  // Ramp sloping left onto floor
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, depth * 0.68), steelMat);
  ramp.position.set(-width * 0.5 - 1.0, 0.06, 0);
  ramp.rotation.z = 0.06;
  ramp.receiveShadow = true;
  group.add(ramp);

  return group;
}

export function buildProp(kind: 'vase' | 'pedestal' | 'sawhorse'): THREE.Group {
  const grp = new THREE.Group();
  if (kind === 'vase') {
    const mat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.1 });
    const trim = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.3 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.85, 14), mat);
    base.position.y = 0.42;
    base.castShadow = true;
    grp.add(base);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.04, 8, 16), trim);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.52;
    grp.add(band);
  } else if (kind === 'pedestal') {
    const marble = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.25, metalness: 0.08 });
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.2, 0.95), marble);
    p.position.y = 0.6;
    p.castShadow = true;
    grp.add(p);
    const bust = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.85 })
    );
    bust.position.y = 1.52;
    grp.add(bust);
  } else {
    const wood = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.72 });
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.42), wood);
    top.position.y = 0.78;
    top.castShadow = true;
    grp.add(top);
    for (const sx of [-0.8, 0.8]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.82, 0.65), wood);
      leg.position.set(sx, 0.39, 0);
      leg.castShadow = true;
      grp.add(leg);
    }
  }
  return grp;
}
