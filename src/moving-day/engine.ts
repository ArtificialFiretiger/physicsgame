import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { movingAudio } from './audio';
import { MOVING_LEVELS } from './levels';
import {
  buildCargoModel,
  buildMover,
  buildMovingTruck,
  buildProp,
  type CargoVisual,
} from './models';
import type { CargoKind, FloorTileDef, MovingHudSnapshot, MovingLevelDef } from './types';

const STORAGE_KEY = 'moving-day-completed-v1';

interface FloorState {
  def: FloorTileDef;
  mesh: THREE.Mesh;
  baseY: number;
  stress: number;
  collapsed: boolean;
}

interface CargoState {
  id: string;
  kind: CargoKind;
  name: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  width: number;
  height: number;
  depth: number;
  baseWeight: number;
  value: number;
  integrity: number; // 0..1
  tiltZ: number; // side-to-side lean
  tiltX: number; // forward/back lean
  tiltVelZ: number;
  tiltVelX: number;
  // Fake spring-sphere fluid slosh inside aquarium!
  sloshX: number;
  sloshVx: number;
  waterLevel: number; // 0..1
  // Sliding drawers for filing cabinet
  drawerExt: number;
  drawerVel: number;
  // Swinging pendulum for grandfather clock
  pendAngle: number;
  pendVel: number;
  delivered: boolean;
  visual: CargoVisual;
}

interface PropState {
  x: number;
  z: number;
  kind: 'vase' | 'pedestal' | 'sawhorse';
  broken: boolean;
  mesh: THREE.Group;
}

interface DustParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

export class MovingDayEngine {
  private mount: HTMLElement;
  private onHud: (snap: MovingHudSnapshot) => void;
  private isSoftwareGl: boolean;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;

  private levelGroup = new THREE.Group();
  private fxGroup = new THREE.Group();

  private levelIndex = 0;
  private levelDef: MovingLevelDef = MOVING_LEVELS[0];
  private completedLevels = new Set<number>();

  private floors: FloorState[] = [];
  private cargo: CargoState[] = [];
  private props: PropState[] = [];
  private dust: DustParticle[] = [];

  private playerMesh!: ReturnType<typeof buildMover>;
  private partnerMesh!: ReturnType<typeof buildMover>;
  private px = 0;
  private pz = 0;
  private pvx = 0;
  private pvz = 0;
  private pyaw = Math.PI * 0.5;
  private walkPhase = 0;

  private carrying: CargoState | null = null;
  private partnerHelping = true;
  private stamina = 1.0;
  private manualLeanX = 0;
  private manualLeanZ = 0;
  private damageCost = 0;
  private cashEarned = 0;
  private elevatorWarning = false;
  private alarmCooldown = 0;
  private elapsed = 0;
  private runTime = 0;
  private cleared = false;
  private toast: string | null = null;
  private toastTimer = 0;

  private keys = new Set<string>();
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private touchLean = 0;
  private frameId = 0;
  private lastTime = 0;
  private lastHudPush = 0;
  private disposed = false;
  private webglError: string | null = null;

  constructor(mount: HTMLElement, onHud: (snap: MovingHudSnapshot) => void) {
    this.mount = mount;
    this.onHud = onHud;
    this.isSoftwareGl = detectSoftwareGl();
    this.loadProgress();
    this.initRenderer();
    if (this.webglError) {
      this.pushHud(true);
      return;
    }
    this.initScene();
    this.bindEvents();
    this.loadLevel(0);
    this.lastTime = performance.now();
    this.tick(this.lastTime);
  }

  public setMoveInput(x: number, z: number) {
    this.touchMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMoveZ = THREE.MathUtils.clamp(z, -1, 1);
  }

  public setLeanInput(lean: number) {
    this.touchLean = THREE.MathUtils.clamp(lean, -1, 1);
  }

  private loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) arr.forEach((n) => typeof n === 'number' && this.completedLevels.add(n));
      }
    } catch {
      // ignore
    }
  }

  private saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(this.completedLevels)));
    } catch {
      // ignore
    }
  }

  private initRenderer() {
    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.webglError = 'WebGL is unavailable in this browser context.';
      return;
    }
    const w = this.mount.clientWidth || window.innerWidth;
    const h = this.mount.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.mount.innerHTML = '';
    this.mount.appendChild(this.renderer.domElement);
  }

  private initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf1ece4);
    this.scene.fog = new THREE.Fog(0xf1ece4, 34, 86);

    const w = this.mount.clientWidth || window.innerWidth;
    const h = this.mount.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.2, 120);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.45;
    this.controls.minDistance = 10;
    this.controls.maxDistance = 38;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xfffbeb, 0x64748b, 0.9);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff3e0, 1.5);
    sun.position.set(14, 24, 16);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -20;
    sun.shadow.camera.right = 20;
    sun.shadow.camera.top = 18;
    sun.shadow.camera.bottom = -18;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    this.scene.add(this.levelGroup);
    this.scene.add(this.fxGroup);

    this.playerMesh = buildMover(0xf59e0b);
    this.scene.add(this.playerMesh.group);

    this.partnerMesh = buildMover(0x38bdf8);
    this.scene.add(this.partnerMesh.group);
  }

  private clearGroup(g: THREE.Group) {
    while (g.children.length > 0) {
      const o = g.children[0];
      g.remove(o);
      o.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh || (c as THREE.Line).isLine) {
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((x) => x.dispose());
          else m.material.dispose();
        }
      });
    }
  }

  public loadLevel(index: number) {
    this.levelIndex = ((index % MOVING_LEVELS.length) + MOVING_LEVELS.length) % MOVING_LEVELS.length;
    this.levelDef = MOVING_LEVELS[this.levelIndex];

    this.scene.background = new THREE.Color(this.levelDef.bgTone);
    this.scene.fog = new THREE.Fog(this.levelDef.bgTone, 36, 86);

    this.clearGroup(this.levelGroup);
    this.clearGroup(this.fxGroup);
    this.floors = [];
    this.cargo = [];
    this.props = [];
    this.dust = [];
    this.carrying = null;
    this.stamina = 1.0;
    this.manualLeanX = 0;
    this.manualLeanZ = 0;
    this.damageCost = 0;
    this.cashEarned = 0;
    this.elevatorWarning = false;
    this.runTime = 0;
    this.cleared = false;

    // For Level 3 Houseboat Dock, add sunlit water below walkways!
    if (this.levelDef.id === 3) {
      const water = new THREE.Mesh(
        new THREE.PlaneGeometry(110, 110),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.25, metalness: 0.12 })
      );
      water.rotation.x = -Math.PI / 2;
      water.position.y = -0.75;
      this.levelGroup.add(water);
    }

    // Build floors
    for (const f of this.levelDef.floors) {
      let color = this.levelDef.floorTone;
      let opacity = 1;
      let transparent = false;
      if (f.kind === 'weak') color = 0xc2956b;
      else if (f.kind === 'glass') {
        color = 0xbae6fd;
        transparent = true;
        opacity = 0.65;
      } else if (f.kind === 'elevator') {
        color = 0x94a3b8;
      }
      const mat = new THREE.MeshStandardMaterial({
        color,
        roughness: f.kind === 'glass' ? 0.12 : 0.78,
        metalness: f.kind === 'elevator' ? 0.55 : 0.06,
        transparent,
        opacity,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(f.width, 0.4, f.depth), mat);
      mesh.position.set(f.x, -0.2, f.z);
      mesh.receiveShadow = true;
      this.levelGroup.add(mesh);

      if (f.kind === 'weak' || f.kind === 'elevator') {
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(f.width, 0.44, f.depth)),
          new THREE.LineBasicMaterial({ color: f.kind === 'weak' ? 0xd97706 : 0xef4444 })
        );
        edges.position.copy(mesh.position);
        this.levelGroup.add(edges);
      }

      this.floors.push({ def: f, mesh, baseY: -0.2, stress: 0, collapsed: false });
    }

    // Build walls
    for (const w of this.levelDef.walls) {
      const color =
        w.style === 'marble' ? 0xf8fafc : w.style === 'wood' ? 0x92400e : 0xe7dfd5;
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(w.width, w.height, w.depth),
        new THREE.MeshStandardMaterial({ color, roughness: w.style === 'marble' ? 0.25 : 0.85 })
      );
      wall.position.set(w.x, w.height * 0.5, w.z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.levelGroup.add(wall);
    }

    // Props (porcelain vases, art pedestals, saw-horse rest stations)
    for (const pr of this.levelDef.props) {
      const mesh = buildProp(pr.kind);
      mesh.position.set(pr.x, 0, pr.z);
      this.levelGroup.add(mesh);
      this.props.push({ x: pr.x, z: pr.z, kind: pr.kind, broken: false, mesh });
    }

    // Yellow moving truck at goal
    const truck = buildMovingTruck(this.levelDef.truck.width, this.levelDef.truck.depth);
    truck.position.set(this.levelDef.truck.x, 0, this.levelDef.truck.z);
    this.levelGroup.add(truck);

    // Signature Cargo Items
    for (const c of this.levelDef.cargo) {
      const visual = buildCargoModel(c.kind, c.width, c.height, c.depth);
      visual.group.position.set(c.x, 0, c.z);
      this.levelGroup.add(visual.group);
      this.cargo.push({
        id: c.id,
        kind: c.kind,
        name: c.name,
        x: c.x,
        y: 0,
        z: c.z,
        vx: 0,
        vz: 0,
        width: c.width,
        height: c.height,
        depth: c.depth,
        baseWeight: c.baseWeight,
        value: c.value,
        integrity: 1,
        tiltZ: 0,
        tiltX: 0,
        tiltVelZ: 0,
        tiltVelX: 0,
        sloshX: 0,
        sloshVx: 0,
        waterLevel: 1,
        drawerExt: 0,
        drawerVel: 0,
        pendAngle: 0,
        pendVel: 0,
        delivered: false,
        visual,
      });
    }

    this.px = this.levelDef.playerStart.x;
    this.pz = this.levelDef.playerStart.z;
    this.pvx = 0;
    this.pvz = 0;
    this.pyaw = Math.PI * 0.5;

    this.camera.position.set(
      this.levelDef.cameraOffset.x,
      this.levelDef.cameraOffset.y,
      this.levelDef.cameraOffset.z
    );
    this.controls.target.set(0, 0.8, 0);
    this.controls.update();

    this.pushHud(true);
  }

  private spawnDust(x: number, y: number, z: number, color = 0xd6bfa2, count = 4) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72 });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), mat.clone());
      m.position.set(x + (Math.random() - 0.5) * 1.4, y, z + (Math.random() - 0.5) * 1.4);
      this.fxGroup.add(m);
      this.dust.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 2.4,
        vy: 1.4 + Math.random() * 2.2,
        vz: (Math.random() - 0.5) * 2.4,
        life: 0.8 + Math.random() * 0.4,
      });
    }
  }

  public grabOrDrop() {
    movingAudio.unlock();
    if (this.cleared) return;
    if (this.carrying) {
      // Set item gently down (check if resting near a saw-horse for stamina bonus!)
      const c = this.carrying;
      c.y = 0;
      c.tiltX *= 0.2;
      c.tiltZ *= 0.2;
      this.carrying = null;
      movingAudio.playThud(0.8);
      this.showToast(`Set down ${c.name}`);
      this.pushHud(true);
      return;
    }

    // Grab nearest undelivered cargo
    let best: CargoState | null = null;
    let bestD = 3.2;
    for (const c of this.cargo) {
      if (c.delivered) continue;
      const d = Math.hypot(c.x - this.px, c.z - this.pz);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    if (best) {
      this.carrying = best;
      movingAudio.playGrab();
      this.showToast(`Lifted ${best.name} — counter-lean with Q/E or Mouse!`);
      this.pushHud(true);
    } else {
      this.showToast('Move closer to a cargo item to lift it');
    }
  }

  public togglePartner() {
    movingAudio.unlock();
    this.partnerHelping = !this.partnerHelping;
    this.showToast(
      this.partnerHelping
        ? 'Co-carrier active: stabilizing heavy end & sharing weight!'
        : 'Solo carry: full weight & faster grip fatigue!'
    );
    this.pushHud(true);
  }

  public resetLevel() {
    movingAudio.unlock();
    this.loadLevel(this.levelIndex);
    this.showToast('Level reset');
  }

  public nextLevel() {
    movingAudio.unlock();
    this.loadLevel((this.levelIndex + 1) % MOVING_LEVELS.length);
  }

  public toggleMute() {
    movingAudio.unlock();
    movingAudio.toggleMute();
    this.pushHud(true);
  }

  private showToast(msg: string) {
    this.toast = msg;
    this.toastTimer = 2.4;
    this.pushHud(true);
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    movingAudio.unlock();
    this.keys.add(e.code);
    if (e.code === 'Space') {
      e.preventDefault();
      this.grabOrDrop();
    } else if (e.code === 'KeyF' || e.code === 'ShiftLeft') {
      this.togglePartner();
    } else if (e.code === 'KeyR') {
      this.resetLevel();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handlePointerMove = (e: PointerEvent) => {
    // Only apply mouse-position counter-lean for fine mouse pointers so touch orbit drags stay steady.
    if (e.pointerType !== 'mouse') return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    this.manualLeanZ = THREE.MathUtils.clamp(-nx * 0.45, -0.5, 0.5);
    this.manualLeanX = THREE.MathUtils.clamp(ny * 0.35, -0.4, 0.4);
  };

  private handleResize = () => {
    const w = this.mount.clientWidth || window.innerWidth;
    const h = this.mount.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('resize', this.handleResize);
  }

  private stepSim(dt: number) {
    this.elapsed += dt;
    if (!this.cleared) this.runTime += dt;
    this.alarmCooldown = Math.max(0, this.alarmCooldown - dt);

    // 1. Player movement
    let ix = this.touchMoveX;
    let iz = this.touchMoveZ;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1;

    // Q / E keyboard + touch counter-lean override
    let keyLean = this.touchLean * 0.65;
    if (this.keys.has('KeyQ')) keyLean += 0.65;
    if (this.keys.has('KeyE')) keyLean -= 0.65;

    const len = Math.hypot(ix, iz);
    const weightPenalty = this.carrying
      ? this.partnerHelping
        ? 0.78
        : 0.56
      : 1.0;
    const maxSpeed = 6.0 * weightPenalty;
    let ax = 0;
    let az = 0;
    if (len > 0.05) {
      const speedScale = Math.min(1, len);
      ix /= len;
      iz /= len;
      const tvx = ix * maxSpeed * speedScale;
      const tvz = iz * maxSpeed * speedScale;
      ax = (tvx - this.pvx) * 8;
      az = (tvz - this.pvz) * 8;
      this.pvx = THREE.MathUtils.lerp(this.pvx, tvx, 10 * dt);
      this.pvz = THREE.MathUtils.lerp(this.pvz, tvz, 10 * dt);
      this.pyaw = Math.atan2(ix, iz);
      this.walkPhase += dt * (this.carrying ? 7 : 10) * speedScale;
    } else {
      ax = -this.pvx * 8;
      az = -this.pvz * 8;
      this.pvx *= Math.pow(0.75, dt * 60);
      this.pvz *= Math.pow(0.75, dt * 60);
    }

    this.px = THREE.MathUtils.clamp(this.px + this.pvx * dt, -11.2, 12.2);
    this.pz = THREE.MathUtils.clamp(this.pz + this.pvz * dt, -4.4, 4.4);

    // Check houseboat floor pitch & roll
    let deckTiltZ = 0;
    let onFloor: FloorState | null = null;
    for (const f of this.floors) {
      if (
        Math.abs(this.px - f.def.x) <= f.def.width * 0.5 &&
        Math.abs(this.pz - f.def.z) <= f.def.depth * 0.5
      ) {
        onFloor = f;
        break;
      }
    }
    if (onFloor && onFloor.def.kind === 'floating') {
      deckTiltZ = Math.sin(this.elapsed * 2.1 + this.px * 0.3) * 0.14;
      onFloor.mesh.rotation.z = deckTiltZ * 0.65;
      onFloor.mesh.position.y = onFloor.baseY + Math.sin(this.elapsed * 1.9) * 0.12;
    }

    // 2. Weak floor stress & elevator alarm
    this.elevatorWarning = false;
    const totalWeight = this.carrying
      ? this.carrying.baseWeight * (this.carrying.kind === 'aquarium' ? 0.45 + 0.55 * this.carrying.waterLevel : 1) +
        (this.partnerHelping ? 26 : 14)
      : 14;

    if (onFloor && onFloor.def.kind === 'weak' && !onFloor.collapsed) {
      const rate = (totalWeight / 65) * (len > 0 ? 1.2 : 0.7);
      onFloor.stress += rate * dt;
      onFloor.mesh.position.y = onFloor.baseY - Math.min(0.28, onFloor.stress * 0.16);
      const stressFrac = Math.min(1, onFloor.stress / (onFloor.def.maxStress ?? 1.8));
      (onFloor.mesh.material as THREE.MeshStandardMaterial).color.setRGB(
        0.76 + stressFrac * 0.22,
        0.58 - stressFrac * 0.26,
        0.42 - stressFrac * 0.25
      );
      if (Math.random() < stressFrac * 0.45) {
        this.spawnDust(this.px, 0.05, this.pz, 0xd6bfa2, 1);
        movingAudio.playCreak();
      }
      if (onFloor.stress >= (onFloor.def.maxStress ?? 1.8)) {
        onFloor.collapsed = true;
        onFloor.mesh.position.y = -0.65;
        this.damageCost += 250;
        this.spawnDust(this.px, 0.1, this.pz, 0x92400e, 14);
        movingAudio.playThud(1.5);
        this.showToast('Floorboard collapsed! -$250 building damage!');
      }
    }

    if (onFloor && onFloor.def.kind === 'elevator' && onFloor.def.weightLimit) {
      if (totalWeight > onFloor.def.weightLimit) {
        this.elevatorWarning = true;
        if (this.alarmCooldown <= 0) {
          movingAudio.playAlarm();
          this.alarmCooldown = 0.55;
        }
      }
    }

    // 3. Stamina & Grip Fatigue
    if (this.carrying) {
      const tiltPenalty = 1 + Math.abs(this.carrying.tiltZ) * 1.4;
      const drain = ((this.carrying.baseWeight / 180) * tiltPenalty) / (this.partnerHelping ? 1.8 : 0.9);
      this.stamina = Math.max(0, this.stamina - drain * dt * 0.35);
      if (this.stamina <= 0.01) {
        const dropped = this.carrying;
        dropped.y = 0;
        dropped.integrity = Math.max(0.2, dropped.integrity - 0.18);
        this.damageCost += 120;
        this.carrying = null;
        movingAudio.playThud(1.4);
        this.showToast(`Grip failed! Dropped ${dropped.name} (-$120 damage)`);
      }
    } else {
      // Recover stamina faster near a saw-horse rest station
      this.stamina = Math.min(1, this.stamina + 0.32 * dt);
    }

    // 4. Cargo Physics: Dynamic Center of Mass, Aquarium Slosh, Sliding Drawers, Pendulum Sway!
    for (const c of this.cargo) {
      if (c.delivered) continue;

      if (this.carrying === c) {
        c.x = THREE.MathUtils.lerp(c.x, this.px + Math.sin(this.pyaw) * 1.15, 14 * dt);
        c.z = THREE.MathUtils.lerp(c.z, this.pz + Math.cos(this.pyaw) * 1.15, 14 * dt);
        c.y = THREE.MathUtils.lerp(c.y, 0.72, 12 * dt);

        const targetLean = keyLean !== 0 ? keyLean : this.manualLeanZ;

        if (c.kind === 'aquarium') {
          // Fake fluid slosh: hidden spring sphere accelerates oppositely to carrier!
          c.sloshVx += (-ax * 0.38 - c.sloshX * 14 - c.sloshVx * 2.2) * dt;
          c.sloshX = THREE.MathUtils.clamp(c.sloshX + c.sloshVx * dt, -0.75, 0.75);
          const dynamicTilt = targetLean + c.sloshX * 0.65 + deckTiltZ * 2.2;
          c.tiltZ = THREE.MathUtils.lerp(c.tiltZ, dynamicTilt, 6 * dt);
          c.tiltX = THREE.MathUtils.lerp(c.tiltX, this.manualLeanX + az * 0.025, 6 * dt);
          if (c.visual.waterMesh) {
            c.visual.waterMesh.rotation.z = -c.tiltZ * 1.15 + c.sloshX * 0.45;
            c.visual.waterMesh.scale.y = Math.max(0.15, c.waterLevel);
          }
          // Spill past 38 degrees!
          if (Math.abs(c.tiltZ) > 0.64 && c.waterLevel > 0.12) {
            c.waterLevel = Math.max(0.12, c.waterLevel - 0.35 * dt);
            this.damageCost += Math.round(90 * dt);
            if (Math.random() < 0.35) {
              this.spawnDust(c.x, c.y + 0.9, c.z, 0x38bdf8, 2);
              movingAudio.playSplash();
            }
          }
        } else if (c.kind === 'cabinet') {
          // Unlocked filing cabinet drawers slide forward when tilted!
          const pullForce = Math.sin(c.tiltZ) * 4.5 + ax * 0.09 + deckTiltZ * 6;
          c.drawerVel += (pullForce - c.drawerVel * 2.8) * dt;
          const prevExt = c.drawerExt;
          c.drawerExt = THREE.MathUtils.clamp(c.drawerExt + c.drawerVel * dt, 0, 1);
          if (c.drawerExt > 0.5 && prevExt <= 0.5) movingAudio.playDrawerClatter();
          c.tiltZ = THREE.MathUtils.lerp(c.tiltZ, targetLean + c.drawerExt * 0.38 + deckTiltZ * 1.5, 6 * dt);
          if (c.visual.drawers) {
            c.visual.drawers.forEach((d, idx) => {
              d.position.z = 0.08 + c.drawerExt * (0.28 + idx * 0.18);
            });
          }
        } else if (c.kind === 'clock') {
          // Tall antique clock with swinging brass pendulum!
          c.pendVel += (-Math.sin(c.pendAngle) * 12 - ax * 0.3 - c.pendVel * 0.85 + deckTiltZ * 8) * dt;
          c.pendAngle = THREE.MathUtils.clamp(c.pendAngle + c.pendVel * dt, -0.78, 0.78);
          c.tiltZ = THREE.MathUtils.lerp(c.tiltZ, targetLean + c.pendAngle * 0.55 + deckTiltZ * 1.4, 5 * dt);
          if (c.visual.pendulum) {
            c.visual.pendulum.rotation.z = c.pendAngle;
          }
        } else {
          // Fragile sculpture: light and responsive
          c.tiltZ = THREE.MathUtils.lerp(c.tiltZ, targetLean + deckTiltZ * 1.2, 8 * dt);
        }

        // Check neighbor porcelain vase / pedestal collisions!
        for (const pr of this.props) {
          if (pr.broken || pr.kind === 'sawhorse') continue;
          if (Math.hypot(c.x - pr.x, c.z - pr.z) < 1.15) {
            pr.broken = true;
            pr.mesh.visible = false;
            this.damageCost += 200;
            c.integrity = Math.max(0.25, c.integrity - 0.16);
            this.spawnDust(pr.x, 0.7, pr.z, 0xf8fafc, 10);
            movingAudio.playGlassBreak();
            this.showToast('Smashed a collectible! -$200 tip penalty!');
          }
        }

        // Deliver into yellow moving truck bay!
        const tr = this.levelDef.truck;
        if (
          Math.abs(c.x - tr.x) <= tr.width * 0.55 &&
          Math.abs(c.z - tr.z) <= tr.depth * 0.55
        ) {
          c.delivered = true;
          c.y = 0.2;
          c.x = tr.x + (Math.random() - 0.5) * 1.8;
          c.z = tr.z + (Math.random() - 0.5) * 1.8;
          c.tiltZ = 0;
          c.tiltX = 0;
          this.carrying = null;
          const payout = Math.round(
            c.value * c.integrity * (c.kind === 'aquarium' ? 0.5 + 0.5 * c.waterLevel : 1)
          );
          this.cashEarned += payout;
          movingAudio.playCash();
          this.showToast(`Loaded ${c.name}! +$${payout}`);
        }
      } else {
        c.tiltZ = THREE.MathUtils.lerp(c.tiltZ, 0, 5 * dt);
        c.tiltX = THREE.MathUtils.lerp(c.tiltX, 0, 5 * dt);
      }

      // Apply transform & update diegetic bubble level CoM indicator!
      c.visual.group.position.set(c.x, c.y, c.z);
      c.visual.group.rotation.z = c.tiltZ;
      c.visual.group.rotation.x = c.tiltX;
      const comNorm = THREE.MathUtils.clamp(c.tiltZ / 0.65, -1, 1);
      c.visual.bubble.position.x = comNorm * (c.width * 0.32);
      (c.visual.bubble.material as THREE.MeshBasicMaterial).color.setHex(
        Math.abs(comNorm) > 0.72 ? 0xef4444 : Math.abs(comNorm) > 0.42 ? 0xf59e0b : 0x10b981
      );
    }

    // Check all cargo loaded!
    if (!this.cleared && this.cargo.every((c) => c.delivered)) {
      this.cleared = true;
      this.completedLevels.add(this.levelIndex);
      this.saveProgress();
      movingAudio.playCash();
      this.pushHud(true);
    }

    // 5. Update mover avatars
    this.playerMesh.group.position.set(this.px, 0, this.pz);
    this.playerMesh.group.rotation.y = this.pyaw;
    const sw = len > 0 ? Math.sin(this.walkPhase) * 0.48 : 0;
    this.playerMesh.leftLeg.rotation.x = sw;
    this.playerMesh.rightLeg.rotation.x = -sw;
    this.playerMesh.arms.rotation.x = this.carrying ? -0.35 : 0;

    // Partner follows behind / opposite side of cargo
    this.partnerMesh.group.visible = this.partnerHelping;
    if (this.partnerHelping) {
      const targetX = this.carrying ? this.carrying.x + Math.sin(this.pyaw) * 1.15 : this.px - Math.sin(this.pyaw) * 1.6;
      const targetZ = this.carrying ? this.carrying.z + Math.cos(this.pyaw) * 1.15 : this.pz - Math.cos(this.pyaw) * 1.6;
      this.partnerMesh.group.position.x = THREE.MathUtils.lerp(this.partnerMesh.group.position.x, targetX, 8 * dt);
      this.partnerMesh.group.position.z = THREE.MathUtils.lerp(this.partnerMesh.group.position.z, targetZ, 8 * dt);
      this.partnerMesh.group.rotation.y = this.pyaw + Math.PI;
      this.partnerMesh.leftLeg.rotation.x = -sw;
      this.partnerMesh.rightLeg.rotation.x = sw;
      this.partnerMesh.arms.rotation.x = this.carrying ? -0.35 : 0;
    }

    // 6. Update dust & water spill particles
    for (let i = this.dust.length - 1; i >= 0; i--) {
      const d = this.dust[i];
      d.life -= dt;
      d.vy -= 7 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      if (d.life <= 0) {
        this.fxGroup.remove(d.mesh);
        d.mesh.geometry.dispose();
        (d.mesh.material as THREE.Material).dispose();
        this.dust.splice(i, 1);
      }
    }

    // Smooth camera follow
    this.controls.target.lerp(new THREE.Vector3(this.px * 0.45, 0.8, this.pz * 0.25), 0.06);
  }

  private pushHud(force = false) {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 120) return;
    this.lastHudPush = now;
    const c = this.carrying;
    const comOffset = c ? THREE.MathUtils.clamp(c.tiltZ / 0.65, -1, 1) : 0;
    this.onHud({
      levelIndex: this.levelIndex,
      levelCount: MOVING_LEVELS.length,
      levelTitle: this.levelDef.title,
      levelSubtitle: this.levelDef.subtitle,
      objective: this.levelDef.objective,
      cashEarned: this.cashEarned,
      damageCost: this.damageCost,
      deliveredCount: this.cargo.filter((x) => x.delivered).length,
      totalCargo: this.cargo.length,
      carryingName: c?.name ?? null,
      carryingKind: c?.kind ?? null,
      stamina: this.stamina,
      comOffset,
      tiltDeg: c ? Math.round((c.tiltZ * 180) / Math.PI) : 0,
      waterLevel: c?.waterLevel ?? 1,
      drawerExtension: c?.drawerExt ?? 0,
      cargoIntegrity: c?.integrity ?? 1,
      partnerHelping: this.partnerHelping,
      elevatorWarning: this.elevatorWarning,
      elapsedSec: Math.floor(this.runTime),
      toast: this.toast,
      cleared: this.cleared,
      muted: movingAudio.isMuted(),
      completedLevels: Array.from(this.completedLevels),
      webglError: this.webglError,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (now: number) => {
    if (this.disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toast = null;
        this.pushHud(true);
      }
    }

    this.stepSim(dt);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.pushHud(false);

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick(performance.now()));
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    if (!this.renderer) return;
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('resize', this.handleResize);
    this.controls?.dispose();
    this.renderer.dispose();
  }
}

function detectSoftwareGl(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}
