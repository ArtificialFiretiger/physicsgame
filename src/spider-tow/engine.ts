import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { towAudio } from './audio';
import { HARBOR_LEVELS } from './levels';
import {
  buildBrittleIce,
  buildFuelDrum,
  buildIceberg,
  buildLighthouseDock,
  buildSeaRock,
  buildSupplyCrate,
  buildTugboat,
} from './models';
import type {
  BodyKind,
  HarborLevelDef,
  SpiderTowHudSnapshot,
  TetherHudInfo,
} from './types';

const STORAGE_KEY = 'elastic-spidertow-completed-v1';
const TETHER_SEGMENTS = 18;
const _vA = new THREE.Vector3();
const _pointer = new THREE.Vector2();

interface SimBody {
  id: string;
  kind: BodyKind;
  label: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  angle: number;
  angVel: number;
  radius: number;
  mass: number;
  invMass: number;
  drag: number;
  maxImpact?: number;
  breakTension?: number;
  strain: number; // accumulated strain on brittle ice
  bobPhase: number;
  delivered: boolean;
  shattered: boolean;
  mesh: THREE.Group;
  turret?: THREE.Group;
}

interface Tether {
  id: number;
  a: SimBody;
  b: SimBody;
  restLength: number;
  k: number; // spring stiffness
  maxForce: number;
  currentTension: number; // 0..1
  slack: boolean;
  line: THREE.Line;
  positions: Float32Array;
}

interface IceShard {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

export class ElasticSpiderTowEngine {
  private mount: HTMLElement;
  private onHud: (snap: SpiderTowHudSnapshot) => void;
  private isSoftwareGl: boolean;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;
  private raycaster = new THREE.Raycaster();

  private waterMesh!: THREE.Mesh;
  private waterGeo!: THREE.PlaneGeometry;
  private waterBaseY!: Float32Array;
  private harborGroup = new THREE.Group();
  private tetherGroup = new THREE.Group();
  private fxGroup = new THREE.Group();

  private levelIndex = 0;
  private levelDef: HarborLevelDef = HARBOR_LEVELS[0];
  private completedLevels = new Set<number>();

  private boat!: SimBody;
  private bodies: SimBody[] = [];
  private clickableMeshes: THREE.Object3D[] = [];
  private tethers: Tether[] = [];
  private whirlpoolMeshes: Array<{ mesh: THREE.Mesh; dir: number; speed: number }> = [];
  private shards: IceShard[] = [];
  private nextTetherId = 1;

  private linkMode = false;
  private linkFirstBody: SimBody | null = null;
  private winching = false;
  private cleared = false;
  private failed: string | null = null;
  private toast: string | null = null;
  private toastTimer = 0;
  private elapsed = 0;
  private lastHudPush = 0;
  private frameId = 0;
  private lastTime = 0;
  private physicsAcc = 0;
  private disposed = false;
  private webglError: string | null = null;

  private keys = new Set<string>();
  private touchSteerX = 0;
  private touchThrust = 0;

  constructor(mount: HTMLElement, onHud: (snap: SpiderTowHudSnapshot) => void) {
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

  public setSteerInput(turn: number, thrust: number) {
    this.touchSteerX = THREE.MathUtils.clamp(turn, -1, 1);
    this.touchThrust = THREE.MathUtils.clamp(thrust, -1, 1);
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
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.mount.innerHTML = '';
    this.mount.appendChild(this.renderer.domElement);
  }

  private initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcce7f5);
    this.scene.fog = new THREE.Fog(0xcce7f5, 42, 108);

    const w = this.mount.clientWidth || window.innerWidth;
    const h = this.mount.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(45, w / h, 0.2, 160);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.44;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 54;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.PAN,
      RIGHT: THREE.MOUSE.ROTATE,
    };

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x0c4a6e, 0.9);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff7ed, 1.55);
    sun.position.set(18, 32, 14);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -30;
    sun.shadow.camera.right = 30;
    sun.shadow.camera.top = 30;
    sun.shadow.camera.bottom = -30;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.5);
    rim.position.set(-20, 12, -20);
    this.scene.add(rim);

    // Animated low-poly stylized arctic ocean surface
    this.waterGeo = new THREE.PlaneGeometry(150, 150, 38, 38);
    this.waterGeo.rotateX(-Math.PI / 2);
    const posAttr = this.waterGeo.attributes.position as THREE.BufferAttribute;
    this.waterBaseY = new Float32Array(posAttr.count);
    for (let i = 0; i < posAttr.count; i++) this.waterBaseY[i] = posAttr.getY(i);

    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.24,
      metalness: 0.14,
      flatShading: true,
    });
    this.waterMesh = new THREE.Mesh(this.waterGeo, waterMat);
    this.waterMesh.receiveShadow = true;
    this.scene.add(this.waterMesh);

    this.scene.add(this.harborGroup);
    this.scene.add(this.tetherGroup);
    this.scene.add(this.fxGroup);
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
    this.levelIndex = ((index % HARBOR_LEVELS.length) + HARBOR_LEVELS.length) % HARBOR_LEVELS.length;
    this.levelDef = HARBOR_LEVELS[this.levelIndex];

    this.clearGroup(this.harborGroup);
    this.clearGroup(this.tetherGroup);
    this.clearGroup(this.fxGroup);

    this.bodies = [];
    this.clickableMeshes = [];
    this.tethers = [];
    this.whirlpoolMeshes = [];
    this.shards = [];
    this.linkFirstBody = null;
    this.cleared = false;
    this.failed = null;
    this.winching = false;

    // Distant perimeter arctic ice shelves for grounded ocean horizon
    const rimIceMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.72, flatShading: true });
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + 0.2;
      const dist = this.levelDef.arenaRadius + 14;
      const h = 4 + (i % 3) * 3;
      const berg = new THREE.Mesh(new THREE.ConeGeometry(7 + (i % 2) * 3, h, 5), rimIceMat);
      berg.position.set(Math.cos(ang) * dist, h * 0.35 - 0.8, Math.sin(ang) * dist);
      berg.rotation.y = ang;
      this.harborGroup.add(berg);
    }

    // Lighthouse delivery dock
    const dock = buildLighthouseDock(this.levelDef.dock.radius);
    dock.position.set(this.levelDef.dock.x, 0, this.levelDef.dock.z);
    this.harborGroup.add(dock);

    // Whirlpool visual rings
    for (const wp of this.levelDef.whirlpools) {
      const grp = new THREE.Group();
      grp.position.set(wp.x, 0.06, wp.z);
      for (let r = 0; r < 3; r++) {
        const ringGeo = new THREE.RingGeometry(
          wp.radius * (0.3 + r * 0.25),
          wp.radius * (0.4 + r * 0.25),
          32,
          1,
          r * 1.4,
          Math.PI * 1.35
        );
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xe0f2fe,
          transparent: true,
          opacity: 0.65 - r * 0.14,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(ringGeo, ringMat);
        mesh.position.y = r * 0.02;
        grp.add(mesh);
        this.whirlpoolMeshes.push({
          mesh,
          dir: wp.clockwise ? -1 : 1,
          speed: 1.8 - r * 0.35,
        });
      }
      this.harborGroup.add(grp);
    }

    // Shallow sandbars (heavy drums need slingshot speed to glide across!)
    const sandMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      roughness: 0.9,
      transparent: true,
      opacity: 0.78,
    });
    for (const sb of this.levelDef.sandbars) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(sb.width, 0.28, sb.depth), sandMat);
      bar.position.set(sb.x, 0.02, sb.z);
      bar.receiveShadow = true;
      this.harborGroup.add(bar);
      const border = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(sb.width, 0.32, sb.depth)),
        new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.7 })
      );
      border.position.copy(bar.position);
      this.harborGroup.add(border);
    }

    // Player Tugboat
    const boatBuilt = buildTugboat();
    boatBuilt.group.position.set(this.levelDef.boatStart.x, 0, this.levelDef.boatStart.z);
    boatBuilt.group.rotation.y = this.levelDef.boatStart.angle;
    this.harborGroup.add(boatBuilt.group);
    this.boat = {
      id: 'boat',
      kind: 'boat',
      label: 'Tugboat',
      x: this.levelDef.boatStart.x,
      z: this.levelDef.boatStart.z,
      vx: 0,
      vz: 0,
      angle: this.levelDef.boatStart.angle,
      angVel: 0,
      radius: 1.65,
      mass: 6.5,
      invMass: 1 / 6.5,
      drag: 1.85,
      strain: 0,
      bobPhase: 0,
      delivered: false,
      shattered: false,
      mesh: boatBuilt.group,
      turret: boatBuilt.turret,
    };
    this.bodies.push(this.boat);

    // Level objects
    for (const def of this.levelDef.bodies) {
      let mesh: THREE.Group;
      if (def.kind === 'iceberg') mesh = buildIceberg(def.radius);
      else if (def.kind === 'brittle') mesh = buildBrittleIce(def.radius);
      else if (def.kind === 'rock') mesh = buildSeaRock(def.radius);
      else if (def.kind === 'crate') mesh = buildSupplyCrate(def.radius);
      else mesh = buildFuelDrum(def.radius);

      mesh.position.set(def.x, 0, def.z);
      this.harborGroup.add(mesh);

      const body: SimBody = {
        id: def.id,
        kind: def.kind,
        label: def.label ?? def.kind,
        x: def.x,
        z: def.z,
        vx: 0,
        vz: 0,
        angle: Math.random() * Math.PI * 2,
        angVel: 0,
        radius: def.radius,
        mass: def.mass,
        invMass: def.mass === Infinity ? 0 : 1 / def.mass,
        drag: def.drag ?? (def.kind === 'iceberg' ? 2.4 : 1.5),
        maxImpact: def.maxImpact,
        breakTension: def.breakTension,
        strain: 0,
        bobPhase: Math.random() * Math.PI * 2,
        delivered: false,
        shattered: false,
        mesh,
      };
      this.bodies.push(body);

      // Add invisible simplified hit cylinder with generous padding for finger taps
      const hitMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(def.radius * 1.35, def.radius * 1.35, 3.2, 12),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.y = 1.0;
      hitMesh.userData.body = body;
      mesh.add(hitMesh);
      this.clickableMeshes.push(hitMesh);
    }

    this.camera.position.set(
      this.levelDef.cameraPos.x,
      this.levelDef.cameraPos.y,
      this.levelDef.cameraPos.z
    );
    this.controls.target.set(
      this.levelDef.cameraTarget.x,
      this.levelDef.cameraTarget.y,
      this.levelDef.cameraTarget.z
    );
    this.controls.update();

    this.pushHud(true);
  }

  private createTether(a: SimBody, b: SimBody) {
    if (a === b || a.shattered || b.shattered) return;
    // Prevent duplicate link between same pair
    if (this.tethers.some((t) => (t.a === a && t.b === b) || (t.a === b && t.b === a))) {
      this.showToast('Already tethered');
      return;
    }

    // Keep max 2 active tethers (oldest pops off cleanly)
    if (this.tethers.length >= 2) {
      this.removeTether(this.tethers[0], false);
    }

    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const positions = new Float32Array(TETHER_SEGMENTS * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xffffff, linewidth: 2 });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    this.tetherGroup.add(line);

    const tether: Tether = {
      id: this.nextTetherId++,
      a,
      b,
      restLength: Math.max(4.0, dist * 0.92),
      k: 26,
      maxForce: 340,
      currentTension: 0,
      slack: true,
      line,
      positions,
    };
    this.tethers.push(tether);
    towAudio.playHarpoonFire();
    this.showToast(`Tethered ${a.label} ↔ ${b.label}`);
    this.pushHud(true);
  }

  private removeTether(tether: Tether, overstrain: boolean) {
    this.tetherGroup.remove(tether.line);
    tether.line.geometry.dispose();
    (tether.line.material as THREE.Material).dispose();
    this.tethers = this.tethers.filter((t) => t !== tether);
    if (overstrain) {
      towAudio.playSnap(true);
      this.showToast('Tether snapped under peak tension!');
    }
    this.pushHud(true);
  }

  public releaseAllTethers() {
    towAudio.unlock();
    if (this.tethers.length === 0) return;
    while (this.tethers.length > 0) {
      this.removeTether(this.tethers[0], false);
    }
    towAudio.playSnap(false);
    this.showToast('Quick-released tethers!');
  }

  public releaseTetherSlot(slot: 0 | 1) {
    towAudio.unlock();
    const t = this.tethers[slot];
    if (!t) return;
    this.removeTether(t, false);
    towAudio.playSnap(false);
  }

  public toggleLinkMode() {
    towAudio.unlock();
    this.linkMode = !this.linkMode;
    this.linkFirstBody = null;
    this.showToast(
      this.linkMode
        ? 'Link Mode: Click two objects to tether them together'
        : 'Harpoon Mode: Click any object to grapple from your tugboat'
    );
    this.pushHud(true);
  }

  public setWinching(active: boolean) {
    this.winching = active;
    this.pushHud(true);
  }

  public resetLevel() {
    towAudio.unlock();
    this.loadLevel(this.levelIndex);
    this.showToast('Harbor reset');
  }

  public nextLevel() {
    towAudio.unlock();
    this.loadLevel((this.levelIndex + 1) % HARBOR_LEVELS.length);
  }

  public soundHorn() {
    towAudio.unlock();
    towAudio.playHorn();
  }

  public toggleMute() {
    towAudio.unlock();
    towAudio.toggleMute();
    this.pushHud(true);
  }

  private showToast(msg: string) {
    this.toast = msg;
    this.toastTimer = 2.4;
    this.pushHud(true);
  }

  private spawnIceShards(body: SimBody, color: number) {
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.3,
      metalness: 0.1,
      flatShading: true,
    });
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + Math.random() * 0.28, 0), mat.clone());
      m.position.set(body.x, 0.5, body.z);
      this.fxGroup.add(m);
      this.shards.push({
        mesh: m,
        x: body.x,
        y: 0.6,
        z: body.z,
        vx: (Math.random() - 0.5) * 9,
        vy: 3.5 + Math.random() * 5,
        vz: (Math.random() - 0.5) * 9,
        life: 2.0,
      });
    }
  }

  private handlePointerDown = (e: PointerEvent) => {
    towAudio.unlock();
    if (e.button !== 0 || this.cleared || this.failed) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.clickableMeshes, false);
    if (hits.length === 0) return;

    const target = hits[0].object.userData.body as SimBody;
    if (!target || target.shattered) return;

    e.stopPropagation();
    if (this.linkMode || e.shiftKey) {
      if (!this.linkFirstBody) {
        this.linkFirstBody = target;
        this.showToast(`Selected ${target.label} — click second object to tether`);
        this.pushHud(true);
      } else {
        this.createTether(this.linkFirstBody, target);
        this.linkFirstBody = null;
        this.pushHud(true);
      }
    } else {
      this.createTether(this.boat, target);
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    towAudio.unlock();
    this.keys.add(e.code);
    if (e.code === 'Space') {
      this.winching = true;
      this.pushHud(true);
    } else if (e.code === 'KeyE' || e.code === 'KeyX') {
      this.releaseAllTethers();
    } else if (e.code === 'Digit1') {
      this.releaseTetherSlot(0);
    } else if (e.code === 'Digit2') {
      this.releaseTetherSlot(1);
    } else if (e.code === 'KeyL') {
      this.toggleLinkMode();
    } else if (e.code === 'KeyR') {
      this.resetLevel();
    } else if (e.code === 'KeyG') {
      this.soundHorn();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === 'Space') {
      this.winching = false;
      this.pushHud(true);
    }
  };

  private handleResize = () => {
    const w = this.mount.clientWidth || window.innerWidth;
    const h = this.mount.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents() {
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('resize', this.handleResize);
  }

  private stepPhysics(dt: number) {
    this.elapsed += dt;

    // 1. Tugboat steering (WASD / Arrow keys + touch joystick relative to XZ world)
    if (!this.cleared && !this.failed) {
      let thrust = this.touchThrust;
      let turn = this.touchSteerX;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) thrust += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) thrust -= 0.72;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) turn += 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) turn -= 1;
      thrust = THREE.MathUtils.clamp(thrust, -1, 1);
      turn = THREE.MathUtils.clamp(turn, -1, 1);

      this.boat.angVel += turn * 6.5 * dt;
      const fx = Math.sin(this.boat.angle);
      const fz = Math.cos(this.boat.angle);
      this.boat.vx += fx * thrust * 24 * dt;
      this.boat.vz += fz * thrust * 24 * dt;
    }

    // 2. Winch & custom ONE-WAY bungee spring forces (F = k * stretch ONLY when dist > restLength)
    for (let i = this.tethers.length - 1; i >= 0; i--) {
      const t = this.tethers[i];
      if (t.a.shattered || t.b.shattered) {
        this.removeTether(t, false);
        continue;
      }
      if (this.winching) {
        t.restLength = Math.max(2.6, t.restLength - 4.2 * dt);
      }

      const dx = t.b.x - t.a.x;
      const dz = t.b.z - t.a.z;
      const dist = Math.hypot(dx, dz) || 0.0001;
      const stretch = dist - t.restLength;

      if (stretch > 0) {
        t.slack = false;
        const nx = dx / dist;
        const nz = dz / dist;
        const force = t.k * stretch;
        t.currentTension = Math.min(1, force / t.maxForce);

        // Apply equal-and-opposite pull force!
        t.a.vx += nx * force * t.a.invMass * dt;
        t.a.vz += nz * force * t.a.invMass * dt;
        t.b.vx -= nx * force * t.b.invMass * dt;
        t.b.vz -= nz * force * t.b.invMass * dt;

        // Track brittle ice floe strain
        if (t.a.breakTension && force > t.a.breakTension * 0.65) {
          t.a.strain += dt * (force / t.a.breakTension);
        }
        if (t.b.breakTension && force > t.b.breakTension * 0.65) {
          t.b.strain += dt * (force / t.b.breakTension);
        }

        // Overstrain snap threshold!
        if (force >= t.maxForce * 1.15) {
          this.removeTether(t, true);
          continue;
        }
      } else {
        t.slack = true;
        t.currentTension = 0;
      }
    }

    // 3. Check brittle ice shattering
    for (const b of this.bodies) {
      if (b.kind === 'brittle' && !b.shattered && b.strain >= 1.15) {
        b.shattered = true;
        b.mesh.visible = false;
        this.spawnIceShards(b, 0x7dd3fc);
        towAudio.playIceCrack();
        this.showToast('Brittle ice floe shattered! Grapple another anchor!');
      }
    }

    // 4. Whirlpools + Water drag + Integration on 2D XZ plane
    for (const b of this.bodies) {
      if (b.shattered || b.mass === Infinity) continue;

      for (const wp of this.levelDef.whirlpools) {
        const dx = b.x - wp.x;
        const dz = b.z - wp.z;
        const d = Math.hypot(dx, dz);
        if (d < wp.radius && d > 0.3) {
          const factor = 1 - d / wp.radius;
          const rx = dx / d;
          const rz = dz / d;
          const sign = wp.clockwise ? -1 : 1;
          const tx = -rz * sign;
          const tz = rx * sign;
          // Tangential swirl + gentle inward suction
          b.vx += (tx * wp.strength - rx * wp.pull) * factor * dt * 2.2;
          b.vz += (tz * wp.strength - rz * wp.pull) * factor * dt * 2.2;
        }
      }

      // Sandbar grounding friction (heavy drums need slingshot momentum!)
      let sandSlow = 1;
      for (const sb of this.levelDef.sandbars) {
        if (
          Math.abs(b.x - sb.x) <= sb.width * 0.5 + b.radius * 0.4 &&
          Math.abs(b.z - sb.z) <= sb.depth * 0.5 + b.radius * 0.4
        ) {
          const speed = Math.hypot(b.vx, b.vz);
          if (b.kind === 'drum' && speed < sb.minSpeedToCross) {
            sandSlow = 0.72; // heavily bogged unless flung fast!
          } else {
            sandSlow = 0.94;
          }
        }
      }

      // Water drag & high angular drag for forgiving maritime feel
      const linDrag = Math.exp(-b.drag * dt) * (sandSlow < 1 ? Math.pow(sandSlow, dt * 60 * 0.3) : 1);
      b.vx *= linDrag;
      b.vz *= linDrag;
      b.angVel *= Math.exp(-4.2 * dt);

      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.angle += b.angVel * dt;

      // Soft harbor perimeter boundary
      const dCenter = Math.hypot(b.x, b.z);
      if (dCenter > this.levelDef.arenaRadius) {
        const nx = b.x / dCenter;
        const nz = b.z / dCenter;
        b.x = nx * this.levelDef.arenaRadius;
        b.z = nz * this.levelDef.arenaRadius;
        const vn = b.vx * nx + b.vz * nz;
        if (vn > 0) {
          b.vx -= 1.4 * vn * nx;
          b.vz -= 1.4 * vn * nz;
        }
      }
    }

    // 5. Circle-circle collisions + fragile crate shatter check
    for (let i = 0; i < this.bodies.length; i++) {
      const a = this.bodies[i];
      if (a.shattered) continue;
      for (let j = i + 1; j < this.bodies.length; j++) {
        const b = this.bodies[j];
        if (b.shattered) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz) || 0.0001;
        const minDist = a.radius + b.radius;
        if (dist < minDist) {
          const nx = dx / dist;
          const nz = dz / dist;
          const pen = minDist - dist;
          const invSum = a.invMass + b.invMass || 1;
          a.x -= nx * pen * (a.invMass / invSum);
          a.z -= nz * pen * (a.invMass / invSum);
          b.x += nx * pen * (b.invMass / invSum);
          b.z += nz * pen * (b.invMass / invSum);

          const rvx = b.vx - a.vx;
          const rvz = b.vz - a.vz;
          const relN = rvx * nx + rvz * nz;
          if (relN < 0) {
            const impactSpeed = Math.abs(relN);
            const imp = (-(1 + 0.35) * relN) / invSum;
            a.vx -= imp * nx * a.invMass;
            a.vz -= imp * nz * a.invMass;
            b.vx += imp * nx * b.invMass;
            b.vz += imp * nz * b.invMass;

            if (impactSpeed > 1.8) towAudio.playBump(impactSpeed);

            if (a.maxImpact && impactSpeed > a.maxImpact && !a.delivered) {
              a.shattered = true;
              a.mesh.visible = false;
              this.spawnIceShards(a, 0x67e8f9);
              towAudio.playIceCrack();
              this.failed = `${a.label} shattered on hard impact! Use smoother braking tethers.`;
              this.pushHud(true);
            }
            if (b.maxImpact && impactSpeed > b.maxImpact && !b.delivered) {
              b.shattered = true;
              b.mesh.visible = false;
              this.spawnIceShards(b, 0x67e8f9);
              towAudio.playIceCrack();
              this.failed = `${b.label} shattered on hard impact! Use smoother braking tethers.`;
              this.pushHud(true);
            }
          }
        }
      }
    }

    // 6. Check dock cargo delivery!
    const dock = this.levelDef.dock;
    let deliveredCount = 0;
    for (const id of this.levelDef.requiredCargoIds) {
      const b = this.bodies.find((x) => x.id === id);
      if (!b) continue;
      if (!b.delivered && !b.shattered) {
        const d = Math.hypot(b.x - dock.x, b.z - dock.z);
        if (d <= dock.radius) {
          b.delivered = true;
          towAudio.playDeliver();
          this.showToast(`${b.label} delivered to dock!`);
        }
      }
      if (b.delivered) deliveredCount++;
    }
    if (!this.cleared && !this.failed && deliveredCount === this.levelDef.requiredCargoIds.length) {
      this.cleared = true;
      this.completedLevels.add(this.levelIndex);
      this.saveProgress();
      towAudio.playHorn();
      this.pushHud(true);
    }

    // 7. Update shards
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.life -= dt;
      s.vy -= 14 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.mesh.position.set(s.x, s.y, s.z);
      s.mesh.rotation.x += dt * 4;
      s.mesh.rotation.y += dt * 3;
      if (s.life <= 0) {
        this.fxGroup.remove(s.mesh);
        s.mesh.geometry.dispose();
        (s.mesh.material as THREE.Material).dispose();
        this.shards.splice(i, 1);
      }
    }
  }

  private syncVisuals() {
    const t = this.elapsed;

    // Animated ocean waves (gentle vertical displacement)
    const posAttr = this.waterGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const px = posAttr.getX(i);
      const pz = posAttr.getZ(i);
      const wave =
        Math.sin(px * 0.16 + t * 1.6) * 0.14 + Math.cos(pz * 0.14 + t * 1.3) * 0.12;
      posAttr.setY(i, this.waterBaseY[i] + wave);
    }
    posAttr.needsUpdate = true;

    // Spin whirlpool foam rings
    for (const wp of this.whirlpoolMeshes) {
      wp.mesh.rotation.z += wp.dir * wp.speed * 0.016;
    }

    // Fake sine-wave buoyancy for every floating body
    for (const b of this.bodies) {
      if (b.shattered) continue;
      const bobY = b.mass === Infinity ? 0 : Math.sin(t * 2.1 + b.bobPhase) * 0.12;
      b.mesh.position.set(b.x, bobY, b.z);
      b.mesh.rotation.y = b.angle;
      if (b.mass !== Infinity) {
        b.mesh.rotation.z = Math.sin(t * 1.7 + b.bobPhase) * 0.04;
        b.mesh.rotation.x = Math.cos(t * 1.4 + b.bobPhase) * 0.03;
      }
    }

    // Tether line geometry + white -> amber -> glowing red vibration feedback!
    for (const th of this.tethers) {
      const ax = th.a.x;
      const az = th.a.z;
      const ay = th.a.kind === 'boat' ? 1.25 : 1.05;
      const bx = th.b.x;
      const bz = th.b.z;
      const by = th.b.kind === 'boat' ? 1.25 : 1.05;

      const mat = th.line.material as THREE.LineBasicMaterial;
      if (th.slack) {
        mat.color.setHex(0xe2e8f0);
      } else if (th.currentTension < 0.45) {
        mat.color.setHex(0xf8fafc);
      } else if (th.currentTension < 0.78) {
        mat.color.setHex(0xf59e0b);
      } else {
        mat.color.setHex(0xef4444);
      }

      const jitter = !th.slack && th.currentTension > 0.68 ? (th.currentTension - 0.68) * 0.9 : 0;
      const sag = th.slack ? Math.max(0.25, th.restLength * 0.12) : 0;

      for (let i = 0; i < TETHER_SEGMENTS; i++) {
        const u = i / (TETHER_SEGMENTS - 1);
        const px = THREE.MathUtils.lerp(ax, bx, u);
        const pz = THREE.MathUtils.lerp(az, bz, u);
        const py = THREE.MathUtils.lerp(ay, by, u) - Math.sin(u * Math.PI) * sag;
        const j = jitter > 0 ? Math.sin(t * 70 + i * 3) * jitter * Math.sin(u * Math.PI) : 0;
        th.positions[i * 3] = px + j;
        th.positions[i * 3 + 1] = py + j * 0.4;
        th.positions[i * 3 + 2] = pz - j;
      }
      th.line.geometry.attributes.position.needsUpdate = true;
    }

    // Gentle camera tracking offset keeps harbor comfortable
    _vA.set(
      THREE.MathUtils.lerp(this.levelDef.cameraTarget.x, this.boat.x, 0.2),
      0,
      THREE.MathUtils.lerp(this.levelDef.cameraTarget.z, this.boat.z, 0.2)
    );
    this.controls.target.lerp(_vA, 0.04);
  }

  private pushHud(force = false) {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 120) return;
    this.lastHudPush = now;
    const deliveredCount = this.levelDef.requiredCargoIds.filter((id) =>
      this.bodies.some((b) => b.id === id && b.delivered)
    ).length;
    const tethers: TetherHudInfo[] = this.tethers.map((t, idx) => ({
      slot: (idx + 1) as 1 | 2,
      aLabel: t.a.label,
      bLabel: t.b.label,
      tension: t.currentTension,
      slack: t.slack,
    }));
    const speedKnots = Math.round(Math.hypot(this.boat.vx, this.boat.vz) * 1.94 * 10) / 10;

    this.onHud({
      levelIndex: this.levelIndex,
      levelCount: HARBOR_LEVELS.length,
      levelTitle: this.levelDef.title,
      levelSubtitle: this.levelDef.subtitle,
      objective: this.levelDef.objective,
      deliveredCount,
      requiredCount: this.levelDef.requiredCargoIds.length,
      tethers,
      linkMode: this.linkMode,
      linkPendingLabel: this.linkFirstBody?.label ?? null,
      winching: this.winching,
      cleared: this.cleared,
      failed: this.failed,
      muted: towAudio.isMuted(),
      toast: this.toast,
      completedLevels: Array.from(this.completedLevels),
      speedKnots,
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
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (this.toastTimer > 0) {
      this.toastTimer -= rawDt;
      if (this.toastTimer <= 0) {
        this.toast = null;
        this.pushHud(true);
      }
    }

    const step = 1 / 60;
    this.physicsAcc += rawDt;
    let sub = 0;
    while (this.physicsAcc >= step && sub < 4) {
      this.stepPhysics(step);
      this.physicsAcc -= step;
      sub++;
    }

    this.syncVisuals();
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
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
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
