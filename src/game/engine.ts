import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { gameAudio } from './audio';
import { LEVELS } from './levels';
import {
  buildBoulder,
  buildCrystalOrb,
  buildEmitterHopper,
  buildGlassBarrier,
  buildGoalBeacon,
  buildPlayerBot,
  buildSeesawAssembly,
  buildSpikeBed,
  buildWeightedCrate,
} from './models';
import { createProceduralTextures, type ProceduralTextures } from './textures';
import {
  PAINT_SPECS,
  type HudSnapshot,
  type LevelDef,
  type PaintType,
  type ToolType,
  type Vec3,
} from './types';

// Reusable scratch math objects (zero GC inside animation loop)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vD = new THREE.Vector3();
const _qA = new THREE.Quaternion();
const _mA = new THREE.Matrix4();
const _zAxis = new THREE.Vector3(0, 0, 1);
const _yAxis = new THREE.Vector3(0, 1, 0);
const _xAxis = new THREE.Vector3(1, 0, 0);
const _pointer = new THREE.Vector2();
const _dummy = new THREE.Object3D();

const WORLD_GRAVITY = -18.0;
const PLAYER_RADIUS = 0.42;
const PLAYER_HEIGHT = 1.65;
const STORAGE_KEY = 'gravity-paintbrush-completed-v1';

interface StaticSurface {
  id: string;
  mesh: THREE.Mesh;
  center: THREE.Vector3;
  halfSize: THREE.Vector3;
  quat: THREE.Quaternion;
  invQuat: THREE.Quaternion;
  paintable: boolean;
  noCollide: boolean;
  preferredFlow?: THREE.Vector3;
}

interface PaintPatch {
  id: number;
  type: PaintType;
  cost: number;
  position: THREE.Vector3;
  normal: THREE.Vector3;
  forceDir: THREE.Vector3;
  width: number;
  height: number;
  range: number;
  basisQuat: THREE.Quaternion;
  invBasisQuat: THREE.Quaternion;
  group: THREE.Group;
  motes: Array<{ u: number; v: number; d: number; speed: number; phase: number }>;
  moteMesh: THREE.InstancedMesh;
  arrowMesh?: THREE.InstancedMesh;
}

interface DynamicBody {
  id: string;
  kind: 'boulder' | 'orb' | 'crate';
  mesh: THREE.Group;
  shadow: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  radius: number;
  halfSize: THREE.Vector3; // used for crates
  mass: number;
  fragile: boolean;
  active: boolean;
  inFieldCooldown: number;
  bounceCooldown: number;
  onSeesawId?: string;
}

interface GlassBarrier {
  id: string;
  mesh: THREE.Group;
  center: THREE.Vector3;
  halfSize: THREE.Vector3;
  breakSpeed: number;
  broken: boolean;
}

interface GlassShard {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
}

interface SeesawState {
  id: string;
  pivot: THREE.Vector3;
  length: number;
  width: number;
  thickness: number;
  maxAngle: number;
  restAngle: number;
  angle: number;
  angVel: number;
  damping: number;
  baseGroup: THREE.Group;
  beamPivot: THREE.Group;
}

interface SpikeZone {
  center: THREE.Vector3;
  halfSize: THREE.Vector3;
  group: THREE.Group;
}

export class GravityPaintbrushEngine {
  private mount: HTMLElement;
  private onHud: (snap: HudSnapshot) => void;
  private isSoftwareGl: boolean;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;
  private textures!: ProceduralTextures;
  private raycaster = new THREE.Raycaster();

  private levelGroup = new THREE.Group();
  private paintGroup = new THREE.Group();
  private fxGroup = new THREE.Group();

  private levelIndex = 0;
  private levelDef: LevelDef = LEVELS[0];
  private completedLevels = new Set<number>();

  private surfaces: StaticSurface[] = [];
  private paintableMeshes: THREE.Mesh[] = [];
  private patches: PaintPatch[] = [];
  private patchMeshes: THREE.Object3D[] = [];
  private bodies: DynamicBody[] = [];
  private glassBarriers: GlassBarrier[] = [];
  private shards: GlassShard[] = [];
  private seesaws: SeesawState[] = [];
  private spikes: SpikeZone[] = [];
  private goalGroup: THREE.Group | null = null;

  private playerMesh!: ReturnType<typeof buildPlayerBot>;
  private playerShadow!: THREE.Mesh;
  private playerPos = new THREE.Vector3();
  private playerVel = new THREE.Vector3();
  private playerGrounded = false;
  private playerYaw = Math.PI * 0.5;
  private walkCycle = 0;

  private brushCursor!: THREE.Group;
  private cursorRing!: THREE.Mesh;
  private cursorBox!: THREE.LineSegments;
  private cursorArrow!: THREE.Mesh;

  private tool: ToolType = 'pull';
  private inkUsed = 0;
  private nextPatchId = 1;
  private cleared = false;
  private clearSummary = '';
  private cameraPresetIndex = 0;
  private camTransition: { targetPos: THREE.Vector3; targetLook: THREE.Vector3 } | null = null;
  private toast: string | null = null;
  private toastTimer = 0;
  private autoDropTimer = 0;
  private autoDropDone = false;
  private elapsed = 0;

  private isPainting = false;
  private strokeStartPoint: THREE.Vector3 | null = null;
  private strokeNormal: THREE.Vector3 | null = null;
  private strokeLastPaint: THREE.Vector3 | null = null;
  private strokeSurface: StaticSurface | null = null;
  private lastPointerMove = 0;

  private keys = new Set<string>();
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private touchJump = false;
  private activePointers = new Set<number>();
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private physicsAcc = 0;
  private lastHudPush = 0;
  private webglError: string | null = null;

  constructor(mount: HTMLElement, onHud: (snap: HudSnapshot) => void) {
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
    this.loadLevel(0, false);
    this.lastTime = performance.now();
    this.tick(this.lastTime);
  }

  public setMoveInput(x: number, z: number) {
    this.touchMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMoveZ = THREE.MathUtils.clamp(z, -1, 1);
  }

  public setJumpPressed(pressed: boolean) {
    this.touchJump = pressed;
  }

  private loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          arr.forEach((n) => {
            if (typeof n === 'number') this.completedLevels.add(n);
          });
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  private saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(this.completedLevels)));
    } catch {
      // ignore storage errors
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

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.handleContextRestored,
      false
    );
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.webglError = 'WebGL context lost. Reloading surface…';
    this.pushHud(true);
  };

  private handleContextRestored = () => {
    this.webglError = null;
    this.pushHud(true);
  };

  private initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdde4ec);
    this.scene.fog = new THREE.Fog(0xdde4ec, 38, 92);

    const w = this.mount.clientWidth || window.innerWidth;
    const h = this.mount.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 140);
    this.camera.position.set(0.5, 7.4, 19.5);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.maxDistance = 42;
    this.controls.minDistance = 6;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE, // disabled when painting
      MIDDLE: THREE.MOUSE.PAN,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    this.controls.enableRotate = true;
    this.controls.addEventListener('start', () => {
      this.camTransition = null;
    });

    // Studio environment map for crisp metal & glass reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Warm key + cool sky hemisphere + soft rim light
    const hemi = new THREE.HemisphereLight(0xeef6ff, 0x64748b, 0.85);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff4e0, 1.55);
    key.position.set(14, 24, 16);
    key.castShadow = !this.isSoftwareGl;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -22;
    key.shadow.camera.right = 22;
    key.shadow.camera.top = 22;
    key.shadow.camera.bottom = -18;
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 65;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xbae6fd, 0.55);
    rim.position.set(-16, 10, -14);
    this.scene.add(rim);

    // Distant architectural horizon floor for spatial grounding
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    const horizonGeo = new THREE.PlaneGeometry(160, 160);
    const horizonMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.92,
      metalness: 0.02,
    });
    const horizon = new THREE.Mesh(horizonGeo, horizonMat);
    horizon.rotation.x = -Math.PI / 2;
    horizon.position.y = -4.2;
    horizon.receiveShadow = true;
    this.scene.add(horizon);

    this.scene.add(this.levelGroup);
    this.scene.add(this.paintGroup);
    this.scene.add(this.fxGroup);

    this.initPlayer();
    this.initBrushCursor();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private initPlayer() {
    this.playerMesh = buildPlayerBot();
    this.scene.add(this.playerMesh.group);

    this.playerShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({
        map: this.textures.shadowDisc,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      })
    );
    this.playerShadow.rotation.x = -Math.PI / 2;
    this.scene.add(this.playerShadow);
  }

  private initBrushCursor() {
    this.brushCursor = new THREE.Group();
    this.brushCursor.visible = false;

    this.cursorRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.12, 32),
      new THREE.MeshBasicMaterial({
        color: 0x4f46e5,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      })
    );
    this.brushCursor.add(this.cursorRing);

    const boxGeo = new THREE.BoxGeometry(2.2, 2.0, 1.0);
    const edges = new THREE.EdgesGeometry(boxGeo);
    this.cursorBox = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({
        color: 0x4f46e5,
        transparent: true,
        opacity: 0.42,
      })
    );
    this.brushCursor.add(this.cursorBox);

    this.cursorArrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.85, 8),
      new THREE.MeshBasicMaterial({ color: 0x4f46e5 })
    );
    this.cursorArrow.rotation.x = Math.PI / 2;
    this.cursorArrow.position.z = 0.65;
    this.brushCursor.add(this.cursorArrow);

    this.scene.add(this.brushCursor);
  }

  private clearGroup(group: THREE.Group) {
    while (group.children.length > 0) {
      const obj = group.children[0];
      group.remove(obj);
      obj.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = child as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
    }
  }

  public loadLevel(index: number, announce = true) {
    const clamped = ((index % LEVELS.length) + LEVELS.length) % LEVELS.length;
    this.levelIndex = clamped;
    this.levelDef = LEVELS[clamped];

    this.clearGroup(this.levelGroup);
    this.clearGroup(this.paintGroup);
    this.clearGroup(this.fxGroup);

    this.surfaces = [];
    this.paintableMeshes = [];
    this.patches = [];
    this.patchMeshes = [];
    this.bodies = [];
    this.glassBarriers = [];
    this.shards = [];
    this.seesaws = [];
    this.spikes = [];
    this.goalGroup = null;
    this.inkUsed = 0;
    this.cleared = false;
    this.clearSummary = '';
    this.autoDropDone = false;
    this.autoDropTimer = 0;
    this.cameraPresetIndex = 0;

    // Build static surfaces
    for (const s of this.levelDef.surfaces) {
      const geo = new THREE.BoxGeometry(s.size.x, s.size.y, s.size.z);
      let mat: THREE.MeshStandardMaterial;
      if (s.material === 'concrete') {
        const cMap = this.textures.concreteMap.clone();
        cMap.needsUpdate = true;
        cMap.repeat.set(Math.max(1, s.size.x / 4), Math.max(1, Math.max(s.size.y, s.size.z) / 4));
        const rMap = this.textures.concreteRough.clone();
        rMap.needsUpdate = true;
        rMap.repeat.copy(cMap.repeat);
        mat = new THREE.MeshStandardMaterial({
          map: cMap,
          roughnessMap: rMap,
          roughness: 0.9,
          metalness: 0.04,
          color: 0xffffff,
        });
      } else if (s.material === 'darkConcrete') {
        const dMap = this.textures.darkConcreteMap.clone();
        dMap.needsUpdate = true;
        dMap.repeat.set(Math.max(1, s.size.x / 4), Math.max(1, Math.max(s.size.y, s.size.z) / 4));
        mat = new THREE.MeshStandardMaterial({
          map: dMap,
          roughness: 0.85,
          metalness: 0.1,
        });
      } else if (s.material === 'hazard') {
        const hMap = this.textures.hazardMap.clone();
        hMap.needsUpdate = true;
        hMap.repeat.set(Math.max(1, s.size.x / 2.2), 1);
        mat = new THREE.MeshStandardMaterial({
          map: hMap,
          roughness: 0.65,
          metalness: 0.2,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
      } else {
        const sMap = this.textures.steelMap.clone();
        sMap.needsUpdate = true;
        sMap.repeat.set(Math.max(1, s.size.x / 3), Math.max(1, s.size.z / 3));
        mat = new THREE.MeshStandardMaterial({
          map: sMap,
          color: 0x475569,
          roughness: 0.34,
          metalness: 0.78,
        });
      }

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(s.center.x, s.center.y, s.center.z);
      if (s.rotation) {
        mesh.rotation.set(s.rotation.x, s.rotation.y, s.rotation.z);
      }
      mesh.castShadow = !s.noCollide;
      mesh.receiveShadow = true;

      const surface: StaticSurface = {
        id: s.id,
        mesh,
        center: new THREE.Vector3(s.center.x, s.center.y, s.center.z),
        halfSize: new THREE.Vector3(s.size.x / 2, s.size.y / 2, s.size.z / 2),
        quat: mesh.quaternion.clone(),
        invQuat: mesh.quaternion.clone().invert(),
        paintable: s.paintable,
        noCollide: !!s.noCollide,
        preferredFlow: s.preferredFlow
          ? new THREE.Vector3(s.preferredFlow.x, s.preferredFlow.y, s.preferredFlow.z).normalize()
          : undefined,
      };
      mesh.userData.surface = surface;
      this.surfaces.push(surface);
      if (s.paintable && !s.noCollide) {
        this.paintableMeshes.push(mesh);
      }
      this.levelGroup.add(mesh);

      // Subtle painted-zone steel rim on paintable slabs for immediate readability
      if (s.paintable && s.size.y >= 1.5 && s.id !== 'floor-main') {
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(geo),
          new THREE.LineBasicMaterial({ color: 0x6366f1, transparent: true, opacity: 0.28 })
        );
        edges.position.copy(mesh.position);
        edges.quaternion.copy(mesh.quaternion);
        this.levelGroup.add(edges);
      }
    }

    // Build hint ghost outlines on recommended paint spots
    if (this.levelDef.hintPatches) {
      for (const h of this.levelDef.hintPatches) {
        const spec = PAINT_SPECS[h.paintType];
        const planeGeo = new THREE.PlaneGeometry(h.size[0], h.size[1]);
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(planeGeo),
          new THREE.LineBasicMaterial({
            color: spec.color,
            transparent: true,
            opacity: 0.55,
          })
        );
        planeGeo.dispose();
        const q = new THREE.Quaternion().setFromUnitVectors(
          _zAxis,
          new THREE.Vector3(h.normal.x, h.normal.y, h.normal.z).normalize()
        );
        edges.quaternion.copy(q);
        edges.position.set(h.position.x, h.position.y, h.position.z);
        this.levelGroup.add(edges);

        // Subtle chevron arrow inside ghost outline
        if (h.flowDir) {
          const arrow = new THREE.Mesh(
            new THREE.ConeGeometry(0.28, 0.72, 6),
            new THREE.MeshBasicMaterial({
              color: spec.color,
              transparent: true,
              opacity: 0.42,
            })
          );
          const dir = new THREE.Vector3(h.flowDir.x, h.flowDir.y, h.flowDir.z).normalize();
          arrow.quaternion.setFromUnitVectors(_yAxis, dir);
          arrow.position.set(h.position.x, h.position.y, h.position.z).addScaledVector(
            new THREE.Vector3(h.normal.x, h.normal.y, h.normal.z),
            0.08
          );
          this.levelGroup.add(arrow);
        }
      }
    }

    // Seesaws
    if (this.levelDef.seesaws) {
      for (const ss of this.levelDef.seesaws) {
        const built = buildSeesawAssembly(ss.length, ss.width, ss.thickness, this.textures);
        built.base.position.set(ss.pivot.x, ss.pivot.y, ss.pivot.z);
        built.beamPivot.position.set(ss.pivot.x, ss.pivot.y, ss.pivot.z);
        built.beamPivot.rotation.z = ss.initialAngle;
        this.levelGroup.add(built.base);
        this.levelGroup.add(built.beamPivot);
        this.seesaws.push({
          id: ss.id,
          pivot: new THREE.Vector3(ss.pivot.x, ss.pivot.y, ss.pivot.z),
          length: ss.length,
          width: ss.width,
          thickness: ss.thickness,
          maxAngle: ss.maxAngle,
          restAngle: ss.restAngle,
          angle: ss.initialAngle,
          angVel: 0,
          damping: ss.damping,
          baseGroup: built.base,
          beamPivot: built.beamPivot,
        });
      }
    }

    // Initial weighted crates
    if (this.levelDef.crates) {
      for (const c of this.levelDef.crates) {
        this.spawnCrate(c.id, c.position, c.size, c.mass);
      }
    }

    // Emitter hoppers
    for (const sp of this.levelDef.spawners) {
      const hopper = buildEmitterHopper(sp.kind);
      hopper.position.set(sp.position.x, sp.position.y + 0.6, sp.position.z);
      this.levelGroup.add(hopper);
    }

    // Shatterable glass barriers
    if (this.levelDef.glass) {
      for (const g of this.levelDef.glass) {
        const mesh = buildGlassBarrier(g.size.x, g.size.y, g.size.z, this.isSoftwareGl);
        mesh.position.set(g.center.x, g.center.y, g.center.z);
        this.levelGroup.add(mesh);
        this.glassBarriers.push({
          id: g.id,
          mesh,
          center: new THREE.Vector3(g.center.x, g.center.y, g.center.z),
          halfSize: new THREE.Vector3(g.size.x / 2, g.size.y / 2, g.size.z / 2),
          breakSpeed: g.breakSpeed,
          broken: false,
        });
      }
    }

    // Spike beds
    if (this.levelDef.spikes) {
      for (const sk of this.levelDef.spikes) {
        const group = buildSpikeBed(sk.size.x, sk.size.z);
        group.position.set(sk.center.x, sk.center.y, sk.center.z);
        this.levelGroup.add(group);
        this.spikes.push({
          center: new THREE.Vector3(sk.center.x, sk.center.y + 0.45, sk.center.z),
          halfSize: new THREE.Vector3(sk.size.x / 2, 0.55, sk.size.z / 2),
          group,
        });
      }
    }

    // Goal beacon
    this.goalGroup = buildGoalBeacon(this.levelDef.goal.radius, this.levelDef.goal.height);
    this.goalGroup.position.set(
      this.levelDef.goal.position.x,
      this.levelDef.goal.position.y,
      this.levelDef.goal.position.z
    );
    this.levelGroup.add(this.goalGroup);

    // Player reset
    this.playerPos.set(
      this.levelDef.playerStart.x,
      this.levelDef.playerStart.y,
      this.levelDef.playerStart.z
    );
    this.playerVel.set(0, 0, 0);
    this.playerGrounded = false;
    this.playerYaw = Math.PI * 0.5;
    this.syncPlayerVisual(0);

    // Camera preset
    const p0 = this.levelDef.cameraPresets[0];
    if (announce) {
      this.camTransition = {
        targetPos: new THREE.Vector3(p0.position.x, p0.position.y, p0.position.z),
        targetLook: new THREE.Vector3(p0.target.x, p0.target.y, p0.target.z),
      };
    } else {
      this.camera.position.set(p0.position.x, p0.position.y, p0.position.z);
      this.controls.target.set(p0.target.x, p0.target.y, p0.target.z);
      this.controls.update();
    }

    this.pushHud(true);
  }

  private spawnCrate(id: string, pos: Vec3, size: Vec3, mass: number) {
    const mesh = buildWeightedCrate(size.x, size.y, size.z);
    mesh.position.set(pos.x, pos.y, pos.z);
    this.fxGroup.add(mesh);

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(size.x * 1.15, size.z * 1.15),
      new THREE.MeshBasicMaterial({
        map: this.textures.shadowDisc,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    this.fxGroup.add(shadow);

    this.bodies.push({
      id,
      kind: 'crate',
      mesh,
      shadow,
      pos: new THREE.Vector3(pos.x, pos.y, pos.z),
      vel: new THREE.Vector3(),
      radius: Math.max(size.x, size.y, size.z) * 0.5,
      halfSize: new THREE.Vector3(size.x / 2, size.y / 2, size.z / 2),
      mass,
      fragile: false,
      active: true,
      inFieldCooldown: 0,
      bounceCooldown: 0,
    });
  }

  public dropFromSpawner() {
    gameAudio.unlock();
    const sp = this.levelDef.spawners[0];
    if (!sp) return;

    // Limit total spawned spheres so performance stays snappy
    const sameKind = this.bodies.filter((b) => b.kind === sp.kind);
    if (sameKind.length >= 4) {
      const oldest = sameKind[0];
      this.removeBody(oldest);
    }

    if (sp.kind === 'crate') {
      this.spawnCrate(
        `crate-drop-${performance.now()}`,
        sp.position,
        { x: 1.25, y: 1.25, z: 1.25 },
        sp.mass
      );
      gameAudio.playImpact(8, true);
      return;
    }

    const mesh = sp.kind === 'orb' ? buildCrystalOrb(sp.radius) : buildBoulder(sp.radius);
    mesh.position.set(sp.position.x, sp.position.y, sp.position.z);
    this.fxGroup.add(mesh);

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(sp.radius * 2.4, sp.radius * 2.4),
      new THREE.MeshBasicMaterial({
        map: this.textures.shadowDisc,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    this.fxGroup.add(shadow);

    this.bodies.push({
      id: `${sp.kind}-${performance.now()}`,
      kind: sp.kind,
      mesh,
      shadow,
      pos: new THREE.Vector3(sp.position.x, sp.position.y, sp.position.z),
      vel: new THREE.Vector3(sp.velocity?.x ?? 0, sp.velocity?.y ?? 0, sp.velocity?.z ?? 0),
      radius: sp.radius,
      halfSize: new THREE.Vector3(sp.radius, sp.radius, sp.radius),
      mass: sp.mass,
      fragile: !!sp.fragile,
      active: true,
      inFieldCooldown: 0,
      bounceCooldown: 0,
    });
    gameAudio.playImpact(6, sp.kind === 'boulder');
  }

  private removeBody(body: DynamicBody) {
    this.fxGroup.remove(body.mesh);
    this.fxGroup.remove(body.shadow);
    body.mesh.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((x) => x.dispose());
        else m.material.dispose();
      }
    });
    body.shadow.geometry.dispose();
    (body.shadow.material as THREE.Material).dispose();
    this.bodies = this.bodies.filter((b) => b !== body);
  }

  public setTool(tool: ToolType) {
    gameAudio.unlock();
    this.tool = tool;
    this.updateBrushCursorStyle();
    this.pushHud(true);
  }

  public clearPaint() {
    gameAudio.unlock();
    while (this.patches.length > 0) {
      this.removePatch(this.patches[0]);
    }
    this.inkUsed = 0;
    gameAudio.playScrub();
    this.showToast('Cleared all paint — ink reclaimed');
    this.pushHud(true);
  }

  public resetLevel() {
    gameAudio.unlock();
    this.loadLevel(this.levelIndex, false);
    this.showToast('Chamber reset');
  }

  public nextLevel() {
    gameAudio.unlock();
    this.loadLevel((this.levelIndex + 1) % LEVELS.length, true);
  }

  public cycleCamera() {
    gameAudio.unlock();
    const presets = this.levelDef.cameraPresets;
    this.cameraPresetIndex = (this.cameraPresetIndex + 1) % presets.length;
    const p = presets[this.cameraPresetIndex];
    this.camTransition = {
      targetPos: new THREE.Vector3(p.position.x, p.position.y, p.position.z),
      targetLook: new THREE.Vector3(p.target.x, p.target.y, p.target.z),
    };
    this.pushHud(true);
  }

  public toggleMute() {
    gameAudio.unlock();
    gameAudio.toggleMute();
    this.pushHud(true);
  }

  private showToast(msg: string) {
    this.toast = msg;
    this.toastTimer = 2.4;
    this.pushHud(true);
  }

  private updateBrushCursorStyle() {
    const color = this.tool === 'scrub' ? 0xef4444 : PAINT_SPECS[this.tool].color;
    (this.cursorRing.material as THREE.MeshBasicMaterial).color.setHex(color);
    (this.cursorBox.material as THREE.LineBasicMaterial).color.setHex(color);
    (this.cursorArrow.material as THREE.MeshBasicMaterial).color.setHex(color);
    this.cursorBox.visible = this.tool !== 'scrub';
    this.cursorArrow.visible = this.tool !== 'scrub';
  }

  private placePaintPatch(
    point: THREE.Vector3,
    normal: THREE.Vector3,
    surface: StaticSurface,
    strokeDir?: THREE.Vector3
  ) {
    if (this.tool === 'scrub') return;
    const spec = PAINT_SPECS[this.tool];
    if (this.inkUsed + spec.inkCost > this.levelDef.inkBudget) {
      this.showToast('Ink tank empty — scrub old paint (5 or Right-Click) to reclaim');
      return;
    }

    // Avoid overlapping an identical nearby patch
    for (const p of this.patches) {
      if (p.position.distanceTo(point) < 1.25 && p.normal.dot(normal) > 0.85) {
        return;
      }
    }

    const n = normal.clone().normalize();
    const basisQuat = new THREE.Quaternion().setFromUnitVectors(_zAxis, n);
    const invBasisQuat = basisQuat.clone().invert();

    // Determine effective gravity/force vector
    const forceDir = new THREE.Vector3();
    let isFlowStrip = false;
    if (this.tool === 'pull') {
      if (strokeDir && strokeDir.lengthSq() > 0.1) {
        forceDir.copy(strokeDir).normalize();
        isFlowStrip = true;
      } else if (surface.preferredFlow && Math.abs(n.y) < 0.5) {
        forceDir.copy(surface.preferredFlow).normalize();
        isFlowStrip = true;
      } else {
        // Pull objects TOWARD the painted surface (ceiling lifts crates up, wall pulls ball toward wall!)
        forceDir.copy(n).negate();
      }
    } else if (this.tool === 'lowg') {
      forceDir.set(0, 1, 0);
    } else if (this.tool === 'highg') {
      forceDir.set(0, -1, 0);
    } else {
      // repulsion: launch outward along surface normal
      forceDir.copy(n);
    }

    const width = isFlowStrip ? 3.2 : 2.8;
    const height = isFlowStrip ? 2.2 : 2.6;
    const range = spec.range;

    const group = new THREE.Group();
    group.position.copy(point).addScaledVector(n, 0.035);
    group.quaternion.copy(basisQuat);

    // 1. Glossy wet paint decal on the surface
    const decalMat = new THREE.MeshPhysicalMaterial({
      map: this.textures.paintDecals[this.tool],
      transparent: true,
      roughness: 0.18,
      metalness: 0.08,
      clearcoat: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const decalMesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), decalMat);
    decalMesh.userData.patchId = this.nextPatchId;
    group.add(decalMesh);
    this.patchMeshes.push(decalMesh);

    // 2. Subtle extruded gravity trigger volume shell (visual reach telegraph!)
    const volGeo = new THREE.BoxGeometry(width * 0.94, height * 0.94, range);
    const volEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(volGeo),
      new THREE.LineBasicMaterial({
        color: spec.color,
        transparent: true,
        opacity: 0.24,
      })
    );
    volEdge.position.z = range * 0.5;
    group.add(volEdge);

    const volTint = new THREE.Mesh(
      volGeo,
      new THREE.MeshBasicMaterial({
        color: spec.color,
        transparent: true,
        opacity: 0.055,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    volTint.position.z = range * 0.5;
    group.add(volTint);

    // 3. Animated floating dust motes & directional chevrons inside the gravity field
    const moteCount = 14;
    const moteGeo = new THREE.OctahedronGeometry(0.11, 0);
    const moteMat = new THREE.MeshBasicMaterial({
      color: spec.color,
      transparent: true,
      opacity: 0.8,
    });
    const moteMesh = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
    moteMesh.frustumCulled = false;
    const motes = Array.from({ length: moteCount }, () => ({
      u: (Math.random() - 0.5) * width * 0.82,
      v: (Math.random() - 0.5) * height * 0.82,
      d: Math.random() * range,
      speed: 1.4 + Math.random() * 1.6,
      phase: Math.random() * Math.PI * 2,
    }));
    group.add(moteMesh);

    // Bold 3D flow chevrons pointing along the exact acceleration direction
    let arrowMesh: THREE.InstancedMesh | undefined;
    if (this.tool === 'pull' || this.tool === 'repel') {
      const aGeo = new THREE.ConeGeometry(0.22, 0.58, 6);
      const aMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.72,
      });
      arrowMesh = new THREE.InstancedMesh(aGeo, aMat, 3);
      arrowMesh.frustumCulled = false;
      group.add(arrowMesh);
    }

    const patch: PaintPatch = {
      id: this.nextPatchId++,
      type: this.tool,
      cost: spec.inkCost,
      position: point.clone(),
      normal: n,
      forceDir,
      width,
      height,
      range,
      basisQuat,
      invBasisQuat,
      group,
      motes,
      moteMesh,
      arrowMesh,
    };

    this.patches.push(patch);
    this.paintGroup.add(group);
    this.inkUsed += spec.inkCost;
    gameAudio.playPaint(this.tool);
    this.pushHud(true);
  }

  private removePatch(patch: PaintPatch) {
    this.paintGroup.remove(patch.group);
    patch.group.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        this.patchMeshes = this.patchMeshes.filter((pm) => pm !== m);
        m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((x) => x.dispose());
        else m.material.dispose();
      }
    });
    this.inkUsed = Math.max(0, this.inkUsed - patch.cost);
    this.patches = this.patches.filter((p) => p !== patch);
  }

  private tryScrubAtPointer(e: PointerEvent): boolean {
    this.updatePointer(e);
    this.raycaster.setFromCamera(_pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.patchMeshes, false);
    if (hits.length > 0) {
      const id = hits[0].object.userData.patchId as number;
      const target = this.patches.find((p) => p.id === id);
      if (target) {
        this.removePatch(target);
        gameAudio.playScrub();
        this.pushHud(true);
        return true;
      }
    }
    return false;
  }

  private updatePointer(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private getPaintHit(e: PointerEvent): {
    point: THREE.Vector3;
    normal: THREE.Vector3;
    surface: StaticSurface;
  } | null {
    this.updatePointer(e);
    this.raycaster.setFromCamera(_pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.paintableMeshes, false);
    if (hits.length === 0) return null;
    const h = hits[0];
    if (!h.face) return null;
    const n = h.face.normal.clone().transformDirection(h.object.matrixWorld).normalize();
    return {
      point: h.point.clone(),
      normal: n,
      surface: h.object.userData.surface as StaticSurface,
    };
  }

  private handlePointerDown = (e: PointerEvent) => {
    gameAudio.unlock();
    this.activePointers.add(e.pointerId);

    // Two-finger pinch/rotate hands control straight back to OrbitControls.
    if (this.activePointers.size >= 2) {
      this.isPainting = false;
      this.strokeStartPoint = null;
      this.strokeNormal = null;
      this.strokeLastPaint = null;
      this.strokeSurface = null;
      this.brushCursor.visible = false;
      this.controls.enabled = true;
      return;
    }

    if (e.button === 2) {
      // Right-click on paint scrubs it; right-drag empty space orbits!
      const scrubbed = this.tryScrubAtPointer(e);
      if (scrubbed) {
        e.stopPropagation();
        this.controls.enabled = false;
        window.setTimeout(() => {
          this.controls.enabled = true;
        }, 40);
      }
      return;
    }

    if (e.button !== 0) return;

    // Shift + Left-Click OR Scrub tool erases
    if (this.tool === 'scrub' || e.shiftKey) {
      if (this.tryScrubAtPointer(e)) {
        this.isPainting = true;
        this.controls.enabled = false;
      }
      return;
    }

    const hit = this.getPaintHit(e);
    if (!hit) {
      // Allow orbiting when dragging empty sky
      this.controls.enabled = true;
      return;
    }

    this.controls.enabled = false;
    this.isPainting = true;
    this.strokeStartPoint = hit.point;
    this.strokeNormal = hit.normal;
    this.strokeLastPaint = hit.point.clone();
    this.strokeSurface = hit.surface;
    this.placePaintPatch(hit.point, hit.normal, hit.surface);
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (this.activePointers.size >= 2) {
      return;
    }
    const now = performance.now();
    if (this.isPainting) {
      if (this.tool === 'scrub' || e.shiftKey) {
        this.tryScrubAtPointer(e);
        return;
      }
      const hit = this.getPaintHit(e);
      if (hit && this.strokeLastPaint && this.strokeNormal && this.strokeSurface) {
        if (hit.point.distanceTo(this.strokeLastPaint) >= 2.2) {
          const strokeDir = _vA.subVectors(hit.point, this.strokeLastPaint);
          if (this.strokeStartPoint) {
            strokeDir.subVectors(hit.point, this.strokeStartPoint);
          }
          // Project stroke onto surface tangent plane
          const proj = strokeDir.dot(hit.normal);
          strokeDir.addScaledVector(hit.normal, -proj);
          if (strokeDir.lengthSq() > 0.2) {
            // Update previous patch's flow direction if drag-painting on wall!
            const lastPatch = this.patches[this.patches.length - 1];
            if (
              lastPatch &&
              lastPatch.type === 'pull' &&
              lastPatch.position.distanceTo(this.strokeLastPaint) < 0.25 &&
              Math.abs(hit.normal.y) < 0.5
            ) {
              lastPatch.forceDir.copy(strokeDir).normalize();
            }
            this.placePaintPatch(hit.point, hit.normal, hit.surface, strokeDir);
            this.strokeLastPaint = hit.point.clone();
          }
        }
      }
      return;
    }

    if (e.pointerType === 'touch') {
      this.brushCursor.visible = false;
      return;
    }

    if (now - this.lastPointerMove < 32) return;
    this.lastPointerMove = now;

    // Update 3D surface-hugging brush preview cursor
    const hit = this.getPaintHit(e);
    if (!hit) {
      this.brushCursor.visible = false;
      return;
    }
    this.brushCursor.visible = true;
    this.brushCursor.position.copy(hit.point).addScaledVector(hit.normal, 0.05);
    this.brushCursor.quaternion.setFromUnitVectors(_zAxis, hit.normal);
    if (this.tool !== 'scrub') {
      const range = PAINT_SPECS[this.tool].range;
      this.cursorBox.scale.set(1, 1, range);
      this.cursorBox.position.z = range * 0.5;
      // Preview force arrow
      if (this.tool === 'pull') {
        if (hit.surface.preferredFlow && Math.abs(hit.normal.y) < 0.5) {
          const localDir = hit.surface.preferredFlow
            .clone()
            .applyQuaternion(this.brushCursor.quaternion.clone().invert());
          this.cursorArrow.quaternion.setFromUnitVectors(_yAxis, localDir);
          this.cursorArrow.position.set(0, 0, 0.55);
        } else {
          this.cursorArrow.quaternion.setFromUnitVectors(_yAxis, new THREE.Vector3(0, 0, -1));
          this.cursorArrow.position.set(0, 0, 0.85);
        }
      } else if (this.tool === 'repel') {
        this.cursorArrow.quaternion.setFromUnitVectors(_yAxis, _zAxis);
        this.cursorArrow.position.set(0, 0, 0.85);
      } else if (this.tool === 'lowg') {
        this.cursorArrow.quaternion.setFromUnitVectors(_yAxis, _yAxis);
        this.cursorArrow.position.set(0, 0, 0.55);
      } else {
        this.cursorArrow.quaternion.setFromUnitVectors(_yAxis, new THREE.Vector3(0, -1, 0));
        this.cursorArrow.position.set(0, 0, 0.55);
      }
    }
  };

  private handlePointerUp = (e?: PointerEvent) => {
    if (e) {
      this.activePointers.delete(e.pointerId);
    } else {
      this.activePointers.clear();
    }
    if (this.activePointers.size === 0) {
      this.isPainting = false;
      this.strokeStartPoint = null;
      this.strokeNormal = null;
      this.strokeLastPaint = null;
      this.strokeSurface = null;
      this.controls.enabled = true;
    }
  };

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    gameAudio.unlock();
    this.keys.add(e.code);

    if (e.code === 'Digit1') this.setTool('pull');
    else if (e.code === 'Digit2') this.setTool('lowg');
    else if (e.code === 'Digit3') this.setTool('highg');
    else if (e.code === 'Digit4') this.setTool('repel');
    else if (e.code === 'Digit5') this.setTool('scrub');
    else if (e.code === 'KeyF') this.dropFromSpawner();
    else if (e.code === 'KeyC') this.clearPaint();
    else if (e.code === 'KeyR') this.resetLevel();
    else if (e.code === 'KeyV') this.cycleCamera();
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleResize = () => {
    const w = this.mount.clientWidth || window.innerWidth;
    const h = this.mount.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    dom.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('resize', this.handleResize);
  }

  private shatterGlass(glass: GlassBarrier, impactVel: THREE.Vector3) {
    if (glass.broken) return;
    glass.broken = true;
    glass.mesh.visible = false;
    gameAudio.playShatter();

    const shardMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    const shardCount = 18;
    for (let i = 0; i < shardCount; i++) {
      const sw = 0.25 + Math.random() * 0.6;
      const sh = 0.25 + Math.random() * 0.7;
      const geo = new THREE.BoxGeometry(0.1, sh, sw);
      const mesh = new THREE.Mesh(geo, shardMat.clone());
      const pos = new THREE.Vector3(
        glass.center.x + (Math.random() - 0.5) * glass.halfSize.x * 2,
        glass.center.y + (Math.random() - 0.5) * glass.halfSize.y * 2,
        glass.center.z + (Math.random() - 0.5) * glass.halfSize.z * 2
      );
      mesh.position.copy(pos);
      mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      this.fxGroup.add(mesh);

      const vel = impactVel
        .clone()
        .multiplyScalar(0.35 + Math.random() * 0.5)
        .add(new THREE.Vector3(Math.random() * 3, Math.random() * 5 + 1.5, (Math.random() - 0.5) * 6));
      this.shards.push({
        mesh,
        pos,
        vel,
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 9,
          (Math.random() - 0.5) * 9,
          (Math.random() - 0.5) * 9
        ),
        life: 3.4,
      });
    }

    if (this.levelDef.goal.triggerBy === 'shatter') {
      this.completeLevel('Glass barrier shattered cleanly by horizontal launch!');
    }
  }

  private shatterOrb(body: DynamicBody) {
    gameAudio.playShatter();
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.7,
      roughness: 0.15,
    });
    for (let i = 0; i < 10; i++) {
      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), shardMat.clone());
      mesh.position.copy(body.pos);
      this.fxGroup.add(mesh);
      this.shards.push({
        mesh,
        pos: body.pos.clone(),
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 7,
          3 + Math.random() * 5,
          (Math.random() - 0.5) * 5
        ),
        rotVel: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
        life: 2.2,
      });
    }
    this.removeBody(body);
    this.showToast('Crystal orb shattered on spikes — adjust wall paint & press F');
  }

  private completeLevel(summary: string) {
    if (this.cleared) return;
    this.cleared = true;
    this.clearSummary = summary;
    this.completedLevels.add(this.levelIndex);
    this.saveProgress();
    gameAudio.playClear();
    this.pushHud(true);
  }

  private computeFieldAccel(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    radius: number,
    isBounceReady: boolean,
    outAccel: THREE.Vector3
  ): { inField: boolean; bounced: boolean; bounceNormal: THREE.Vector3 | null; lowG: boolean } {
    outAccel.set(0, WORLD_GRAVITY, 0);
    let inField = false;
    let bounced = false;
    let bounceNormal: THREE.Vector3 | null = null;
    let lowG = false;

    for (const p of this.patches) {
      // Transform world position into patch local space (+Z = outward normal)
      _vB.subVectors(pos, p.position).applyQuaternion(p.invBasisQuat);
      if (
        Math.abs(_vB.x) <= p.width * 0.5 + radius &&
        Math.abs(_vB.y) <= p.height * 0.5 + radius &&
        _vB.z >= -radius * 0.6 &&
        _vB.z <= p.range + radius * 0.4
      ) {
        inField = true;
        if (p.type === 'pull') {
          // Override default gravity with directional paint acceleration!
          const spec = PAINT_SPECS.pull;
          outAccel.copy(p.forceDir).multiplyScalar(spec.force);
          // Slight centering damping perpendicular to the surface when dragging along a wall strip
          if (Math.abs(p.normal.z) > 0.5) {
            outAccel.z += -_vB.z * 2.5 - vel.z * 2.8;
          }
          // Gentle terminal clamp along gravity wall so kinetic launch hits cleanly
          if (vel.lengthSq() > 260 && vel.dot(p.forceDir) > 0) {
            outAccel.multiplyScalar(0.15);
          }
        } else if (p.type === 'lowg') {
          lowG = true;
          outAccel.y = WORLD_GRAVITY * PAINT_SPECS.lowg.force;
        } else if (p.type === 'highg') {
          outAccel.y = WORLD_GRAVITY * PAINT_SPECS.highg.force;
        } else if (p.type === 'repel' && isBounceReady && _vB.z < 1.8 + radius) {
          bounced = true;
          bounceNormal = p.normal;
        }
      }
    }

    return { inField, bounced, bounceNormal, lowG };
  }

  private resolveSphereVsSurface(body: DynamicBody, s: StaticSurface) {
    if (s.noCollide) return;
    _vA.subVectors(body.pos, s.center).applyQuaternion(s.invQuat);
    const cx = THREE.MathUtils.clamp(_vA.x, -s.halfSize.x, s.halfSize.x);
    const cy = THREE.MathUtils.clamp(_vA.y, -s.halfSize.y, s.halfSize.y);
    const cz = THREE.MathUtils.clamp(_vA.z, -s.halfSize.z, s.halfSize.z);
    _vB.set(cx, cy, cz);
    _vC.subVectors(_vA, _vB);
    const distSq = _vC.lengthSq();
    const r = body.kind === 'crate' ? body.halfSize.y : body.radius;

    if (distSq < r * r) {
      let dist = Math.sqrt(distSq);
      if (dist < 0.0001) {
        // Fallback push along shallowest axis
        const dx = s.halfSize.x - Math.abs(_vA.x);
        const dy = s.halfSize.y - Math.abs(_vA.y);
        const dz = s.halfSize.z - Math.abs(_vA.z);
        if (dx < dy && dx < dz) {
          _vC.set(_vA.x >= 0 ? 1 : -1, 0, 0);
          dist = -dx;
        } else if (dy < dz) {
          _vC.set(0, _vA.y >= 0 ? 1 : -1, 0);
          dist = -dy;
        } else {
          _vC.set(0, 0, _vA.z >= 0 ? 1 : -1);
          dist = -dz;
        }
      } else {
        _vC.divideScalar(dist);
      }

      const pen = r - dist;
      _vD.copy(_vC).applyQuaternion(s.quat).normalize();
      body.pos.addScaledVector(_vD, pen);

      const vn = body.vel.dot(_vD);
      if (vn < 0) {
        const restitution = body.kind === 'crate' ? 0.12 : 0.34;
        body.vel.addScaledVector(_vD, -(1 + restitution) * vn);
        if (Math.abs(vn) > 2.2) {
          gameAudio.playImpact(Math.abs(vn), body.kind !== 'orb');
        }
        // Subtle tangential friction
        const friction = body.kind === 'crate' ? 0.9 : 0.985;
        const vt = _vA.copy(body.vel).addScaledVector(_vD, -body.vel.dot(_vD));
        body.vel.sub(vt).addScaledVector(vt, friction);
      }
    }
  }

  private resolveBodyVsSeesaw(body: DynamicBody, ss: SeesawState): number {
    // Returns torque contribution around Z
    _qA.setFromAxisAngle(_zAxis, ss.angle);
    const invQ = _mA.makeRotationFromQuaternion(_qA).invert();
    _vA.subVectors(body.pos, ss.pivot).applyMatrix4(invQ);

    const halfL = ss.length * 0.5;
    const halfW = ss.width * 0.5;
    const halfT = ss.thickness * 0.5;
    const r = body.kind === 'crate' ? body.halfSize.y : body.radius;

    if (
      Math.abs(_vA.x) <= halfL + r * 0.6 &&
      Math.abs(_vA.z) <= halfW + r * 0.6 &&
      _vA.y >= -halfT - r &&
      _vA.y <= halfT + r
    ) {
      if (_vA.y >= 0) {
        const pen = halfT + r - _vA.y;
        _vD.set(0, 1, 0).applyQuaternion(_qA).normalize();
        body.pos.addScaledVector(_vD, pen);
        const vn = body.vel.dot(_vD);
        if (vn < 0) {
          body.vel.addScaledVector(_vD, -1.1 * vn);
        }
        // Friction keeps crates grounded on tilted beam
        body.vel.x *= 0.88;
        body.vel.z *= 0.88;
        body.onSeesawId = ss.id;
        // Torque = r_x * F_y (downward force on +X gives negative Z torque!)
        return _vA.x * -body.mass * 1.45;
      }
    }
    return 0;
  }

  private stepPhysics(dt: number) {
    this.elapsed += dt;

    // Auto-drop initial puzzle projectile once
    const firstSpawner = this.levelDef.spawners[0];
    if (firstSpawner?.autoDropDelay && !this.autoDropDone) {
      this.autoDropTimer += dt;
      if (this.autoDropTimer >= firstSpawner.autoDropDelay) {
        this.autoDropDone = true;
        this.dropFromSpawner();
      }
    }

    // Rotate camera with Q/E
    if (this.keys.has('KeyQ') || this.keys.has('KeyE')) {
      const dir = this.keys.has('KeyQ') ? 1 : -1;
      const offset = _vA.subVectors(this.camera.position, this.controls.target);
      offset.applyAxisAngle(_yAxis, dir * 1.4 * dt);
      this.camera.position.copy(this.controls.target).add(offset);
      this.camTransition = null;
    }

    // Accumulate seesaw torques
    const torques = new Map<string, number>();
    for (const ss of this.seesaws) {
      torques.set(ss.id, 0);
    }

    // Step dynamic bodies
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i];
      b.inFieldCooldown = Math.max(0, b.inFieldCooldown - dt);
      b.bounceCooldown = Math.max(0, b.bounceCooldown - dt);
      b.onSeesawId = undefined;

      const field = this.computeFieldAccel(
        b.pos,
        b.vel,
        b.kind === 'crate' ? b.halfSize.y : b.radius,
        b.bounceCooldown <= 0,
        _vA
      );
      b.vel.addScaledVector(_vA, dt);

      if (field.bounced && field.bounceNormal) {
        const launch = PAINT_SPECS.repel.force;
        b.vel.addScaledVector(field.bounceNormal, launch);
        b.bounceCooldown = 0.35;
        gameAudio.playBounce();
      }

      // Air drag (slightly stronger in Low-G glide!)
      const drag = field.lowG ? 0.96 : 0.996;
      b.vel.multiplyScalar(Math.pow(drag, dt * 60));
      b.pos.addScaledVector(b.vel, dt);

      // Collide against static surfaces
      for (const s of this.surfaces) {
        this.resolveSphereVsSurface(b, s);
      }

      // Collide against seesaws
      for (const ss of this.seesaws) {
        const t = this.resolveBodyVsSeesaw(b, ss);
        if (t !== 0) {
          torques.set(ss.id, (torques.get(ss.id) ?? 0) + t);
        }
      }

      // Collide against shatterable glass barriers
      for (const g of this.glassBarriers) {
        if (g.broken) continue;
        const r = b.kind === 'crate' ? b.halfSize.y : b.radius;
        if (
          Math.abs(b.pos.x - g.center.x) <= g.halfSize.x + r &&
          Math.abs(b.pos.y - g.center.y) <= g.halfSize.y + r &&
          Math.abs(b.pos.z - g.center.z) <= g.halfSize.z + r
        ) {
          const speed = b.vel.length();
          if (speed >= g.breakSpeed) {
            this.shatterGlass(g, b.vel);
            b.vel.multiplyScalar(0.82);
          } else {
            b.vel.x *= -0.5;
            b.pos.x = g.center.x - Math.sign(g.center.x - b.pos.x || 1) * (g.halfSize.x + r + 0.05);
            gameAudio.playImpact(speed, true);
          }
        }
      }

      // Check hazard spikes (fragile crystal orb shatters!)
      if (b.fragile) {
        let hitSpike = false;
        for (const sk of this.spikes) {
          if (
            Math.abs(b.pos.x - sk.center.x) <= sk.halfSize.x + b.radius * 0.5 &&
            Math.abs(b.pos.y - sk.center.y) <= sk.halfSize.y + b.radius * 0.6 &&
            Math.abs(b.pos.z - sk.center.z) <= sk.halfSize.z + b.radius * 0.5
          ) {
            hitSpike = true;
            break;
          }
        }
        if (hitSpike) {
          this.shatterOrb(b);
          continue;
        }
      }

      // Check goal zone trigger for orbs/any
      const g = this.levelDef.goal;
      const distXZ = Math.hypot(b.pos.x - g.position.x, b.pos.z - g.position.z);
      if (
        (g.triggerBy === 'orb' && b.kind === 'orb') ||
        (g.triggerBy === 'any' && b.kind !== 'crate')
      ) {
        if (distXZ <= g.radius && b.pos.y >= g.position.y - 0.5 && b.pos.y <= g.position.y + g.height) {
          this.completeLevel(
            b.kind === 'orb'
              ? 'Crystal orb navigated safely past every spike bed!'
              : 'Test objective achieved!'
          );
        }
      }

      // Spin visual for spheres
      b.mesh.position.copy(b.pos);
      if (b.kind !== 'crate') {
        b.mesh.rotation.z -= (b.vel.x * dt) / b.radius;
        b.mesh.rotation.x += (b.vel.z * dt) / b.radius;
      }

      // Ground contact shadow projection
      b.shadow.position.set(b.pos.x, Math.max(0.03, this.estimateGroundY(b.pos) + 0.03), b.pos.z);
      const hAbove = Math.max(0, b.pos.y - b.shadow.position.y);
      const sScale = Math.max(0.25, 1 - hAbove * 0.09);
      b.shadow.scale.setScalar(sScale);
      (b.shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.45 * sScale);

      // Respawn/remove if out of bounds
      if (b.pos.y < this.levelDef.boundsY) {
        this.removeBody(b);
      }
    }

    // Update hinged seesaw beams
    for (const ss of this.seesaws) {
      const extTorque = torques.get(ss.id) ?? 0;
      const spring = (ss.restAngle - ss.angle) * 5.2;
      const acc = (extTorque + spring - ss.angVel * ss.damping) / 6.5;
      ss.angVel += acc * dt;
      ss.angle += ss.angVel * dt;
      if (ss.angle > ss.maxAngle) {
        ss.angle = ss.maxAngle;
        ss.angVel *= -0.15;
      } else if (ss.angle < -ss.maxAngle) {
        ss.angle = -ss.maxAngle;
        ss.angVel *= -0.15;
      }
      ss.beamPivot.rotation.z = ss.angle;
    }

    // Update player avatar (bound to standard world gravity!)
    this.stepPlayer(dt);

    // Update shattering glass shards
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const sh = this.shards[i];
      sh.life -= dt;
      sh.vel.y += WORLD_GRAVITY * 0.8 * dt;
      sh.pos.addScaledVector(sh.vel, dt);
      sh.mesh.position.copy(sh.pos);
      sh.mesh.rotation.x += sh.rotVel.x * dt;
      sh.mesh.rotation.y += sh.rotVel.y * dt;
      sh.mesh.rotation.z += sh.rotVel.z * dt;
      if (sh.life < 0.8) {
        (sh.mesh.material as THREE.MeshPhysicalMaterial).opacity = Math.max(0, sh.life * 0.9);
      }
      if (sh.life <= 0) {
        this.fxGroup.remove(sh.mesh);
        sh.mesh.geometry.dispose();
        (sh.mesh.material as THREE.Material).dispose();
        this.shards.splice(i, 1);
      }
    }
  }

  private estimateGroundY(pos: THREE.Vector3): number {
    let best = -4.15;
    for (const s of this.surfaces) {
      if (s.noCollide) continue;
      if (
        Math.abs(pos.x - s.center.x) <= s.halfSize.x + 0.2 &&
        Math.abs(pos.z - s.center.z) <= s.halfSize.z + 0.2
      ) {
        const top = s.center.y + s.halfSize.y;
        if (top <= pos.y + 0.1 && top > best) {
          best = top;
        }
      }
    }
    return best;
  }

  private stepPlayer(dt: number) {
    let ix = this.touchMoveX;
    let iz = this.touchMoveZ;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1;

    const moveSpeed = 6.2;
    const len = Math.hypot(ix, iz);
    if (len > 0.05) {
      if (len > 1) {
        ix /= len;
        iz /= len;
      }
      // Move relative to camera horizontal view!
      this.camera.getWorldDirection(_vA);
      _vA.y = 0;
      _vA.normalize();
      _vB.crossVectors(_vA, _yAxis).normalize();
      _vC.set(0, 0, 0).addScaledVector(_vB, ix).addScaledVector(_vA, -iz);
      const speedScale = Math.min(1, len);
      if (_vC.lengthSq() > 0.0001) {
        _vC.normalize();
      }
      this.playerVel.x = THREE.MathUtils.lerp(
        this.playerVel.x,
        _vC.x * moveSpeed * speedScale,
        12 * dt,
      );
      this.playerVel.z = THREE.MathUtils.lerp(
        this.playerVel.z,
        _vC.z * moveSpeed * speedScale,
        12 * dt,
      );
      const targetYaw = Math.atan2(_vC.x, _vC.z);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, 12 * dt);
      this.walkCycle += dt * 10 * speedScale;
    } else {
      this.playerVel.x *= Math.pow(0.75, dt * 60);
      this.playerVel.z *= Math.pow(0.75, dt * 60);
    }

    if ((this.keys.has('Space') || this.touchJump) && this.playerGrounded) {
      this.playerVel.y = 7.4;
      this.playerGrounded = false;
      gameAudio.playImpact(4, false);
    }

    // Player stays bound to standard world gravity (no motion sickness!)
    this.playerVel.y += WORLD_GRAVITY * dt;
    this.playerPos.addScaledVector(this.playerVel, dt);
    this.playerGrounded = false;

    // Collide player feet vs static surfaces (simple clean AABB/top check)
    for (const s of this.surfaces) {
      if (s.noCollide) continue;
      if (
        Math.abs(this.playerPos.x - s.center.x) <= s.halfSize.x + PLAYER_RADIUS &&
        Math.abs(this.playerPos.z - s.center.z) <= s.halfSize.z + PLAYER_RADIUS
      ) {
        const top = s.center.y + s.halfSize.y;
        if (this.playerPos.y <= top && this.playerPos.y >= top - 1.15 && this.playerVel.y <= 0) {
          this.playerPos.y = top;
          this.playerVel.y = 0;
          this.playerGrounded = true;
        }
      }
    }

    // Collide player vs seesaw bridge!
    for (const ss of this.seesaws) {
      const dx = this.playerPos.x - ss.pivot.x;
      const dz = this.playerPos.z - ss.pivot.z;
      if (Math.abs(dx) <= ss.length * 0.5 + 0.3 && Math.abs(dz) <= ss.width * 0.5 + 0.2) {
        const surfaceY = ss.pivot.y + Math.sin(ss.angle) * dx + ss.thickness * 0.5;
        if (this.playerPos.y <= surfaceY && this.playerPos.y >= surfaceY - 1.2 && this.playerVel.y <= 0) {
          this.playerPos.y = surfaceY;
          this.playerVel.y = 0;
          this.playerGrounded = true;
        }
      }
    }

    // Keep player out of void
    if (this.playerPos.y < this.levelDef.boundsY + 2) {
      this.playerPos.set(
        this.levelDef.playerStart.x,
        this.levelDef.playerStart.y + 0.5,
        this.levelDef.playerStart.z
      );
      this.playerVel.set(0, 0, 0);
    }

    // Check player goal trigger
    const g = this.levelDef.goal;
    if (g.triggerBy === 'player' || g.triggerBy === 'any') {
      const distXZ = Math.hypot(this.playerPos.x - g.position.x, this.playerPos.z - g.position.z);
      if (distXZ <= g.radius && Math.abs(this.playerPos.y - g.position.y) < 1.8) {
        this.completeLevel('Balanced bridge aligned and crossed!');
      }
    }

    this.syncPlayerVisual(len > 0 && this.playerGrounded ? 1 : 0);
  }

  private syncPlayerVisual(moving: number) {
    this.playerMesh.group.position.copy(this.playerPos);
    this.playerMesh.group.rotation.y = this.playerYaw;
    const swing = moving ? Math.sin(this.walkCycle) * 0.45 : 0;
    this.playerMesh.leftLeg.rotation.x = swing;
    this.playerMesh.rightLeg.rotation.x = -swing;

    // Update backpack ink tank fill level & color
    const frac = Math.max(0.05, 1 - this.inkUsed / this.levelDef.inkBudget);
    this.playerMesh.tankLiquid.scale.y = frac;
    const tint = this.tool === 'scrub' ? 0x94a3b8 : PAINT_SPECS[this.tool].color;
    const mat = this.playerMesh.tankLiquid.material as THREE.MeshStandardMaterial;
    mat.color.setHex(tint);
    mat.emissive.setHex(tint);

    this.playerShadow.position.set(
      this.playerPos.x,
      Math.max(0.03, this.estimateGroundY(this.playerPos) + 0.03),
      this.playerPos.z
    );
  }

  private animateFields(t: number) {
    // Animate floating dust motes & directional chevrons inside every gravity volume
    for (const p of this.patches) {
      const localForce = _vA.copy(p.forceDir).applyQuaternion(p.invBasisQuat).normalize();
      for (let i = 0; i < p.motes.length; i++) {
        const m = p.motes[i];
        const cycle = (t * m.speed + m.phase) % 1;
        let lx = m.u;
        let ly = m.v;
        let lz = m.d;
        if (p.type === 'pull') {
          lx += (cycle - 0.5) * localForce.x * 2.2;
          ly += (cycle - 0.5) * localForce.y * 2.2;
          lz += (cycle - 0.5) * localForce.z * 2.2;
        } else if (p.type === 'lowg') {
          ly += Math.sin(t * 2.2 + m.phase) * 0.65;
        } else if (p.type === 'highg') {
          ly += (0.5 - cycle) * 1.8;
        } else {
          lz = cycle * p.range;
        }
        _dummy.position.set(
          THREE.MathUtils.clamp(lx, -p.width * 0.45, p.width * 0.45),
          THREE.MathUtils.clamp(ly, -p.height * 0.45, p.height * 0.45),
          THREE.MathUtils.clamp(lz, 0.15, p.range - 0.15)
        );
        const s = 0.65 + Math.sin(t * 3 + m.phase) * 0.25;
        _dummy.scale.setScalar(s);
        _dummy.rotation.set(t * 1.5, m.phase, 0);
        _dummy.updateMatrix();
        p.moteMesh.setMatrixAt(i, _dummy.matrix);
      }
      p.moteMesh.instanceMatrix.needsUpdate = true;

      if (p.arrowMesh) {
        const q = _qA.setFromUnitVectors(_yAxis, localForce);
        for (let i = 0; i < 3; i++) {
          const phase = ((t * 1.35 + i / 3) % 1) - 0.5;
          _dummy.position.set(
            localForce.x * phase * 2.2,
            localForce.y * phase * 2.2,
            Math.max(0.5, 1.4 + localForce.z * phase * 1.8)
          );
          _dummy.quaternion.copy(q);
          _dummy.scale.setScalar(1);
          _dummy.updateMatrix();
          p.arrowMesh.setMatrixAt(i, _dummy.matrix);
        }
        p.arrowMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // Subtle rotation on goal beacon ring
    if (this.goalGroup) {
      this.goalGroup.rotation.y = t * 0.4;
    }
  }

  private pushHud(force = false) {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 120) return;
    this.lastHudPush = now;
    const preset = this.levelDef.cameraPresets[this.cameraPresetIndex];
    this.onHud({
      levelIndex: this.levelIndex,
      levelCount: LEVELS.length,
      levelTitle: this.levelDef.title,
      levelSubtitle: this.levelDef.subtitle,
      objective: this.levelDef.objective,
      dropLabel: this.levelDef.dropLabel,
      inkUsed: this.inkUsed,
      inkBudget: this.levelDef.inkBudget,
      patchCount: this.patches.length,
      tool: this.tool,
      cleared: this.cleared,
      clearSummary: this.clearSummary,
      muted: gameAudio.isMuted(),
      cameraPresetIndex: this.cameraPresetIndex,
      cameraPresetName: preset?.name ?? 'View',
      toast: this.toast,
      completedLevels: Array.from(this.completedLevels),
      allowedPaints: this.levelDef.allowedPaints,
      tip: this.levelDef.tip,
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

    // Smooth camera preset transition
    if (this.camTransition) {
      this.camera.position.lerp(this.camTransition.targetPos, 1 - Math.exp(-6 * rawDt));
      this.controls.target.lerp(this.camTransition.targetLook, 1 - Math.exp(-6 * rawDt));
      if (this.camera.position.distanceTo(this.camTransition.targetPos) < 0.08) {
        this.camTransition = null;
      }
    }
    this.controls.update();

    // Toast fade timer
    if (this.toastTimer > 0) {
      this.toastTimer -= rawDt;
      if (this.toastTimer <= 0) {
        this.toast = null;
        this.pushHud(true);
      }
    }

    // Fixed-timestep physics (sub-stepped at 60Hz for rock-solid puzzle behavior)
    const step = 1 / 60;
    this.physicsAcc += rawDt;
    let sub = 0;
    while (this.physicsAcc >= step && sub < 4) {
      this.stepPhysics(step);
      this.physicsAcc -= step;
      sub++;
    }

    this.animateFields(this.elapsed);
    this.renderer.render(this.scene, this.camera);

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
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    dom.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('resize', this.handleResize);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.controls?.dispose();
    this.textures?.dispose();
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

// Keep unused reference guard clean
void _xAxis;
