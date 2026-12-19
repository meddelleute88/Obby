import * as THREE from 'three';
import { cloneRepeatedTexture, ProceduralTextureLibrary } from './textures';
import { MinimapPoint } from './types';

export type PlatformKind =
  | 'solid'
  | 'moving'
  | 'bounce'
  | 'boost'
  | 'crumble'
  | 'lava'
  | 'kill'
  | 'ice'
  | 'checkpoint'
  | 'finish';

export interface CheckpointData {
  pos: THREE.Vector3;
  yaw: number;
}

export interface PlatformEntity {
  id: string;
  kind: PlatformKind;
  mesh: THREE.Object3D;
  basePos: THREE.Vector3;
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  half: THREE.Vector3;
  yaw: number; // Y-axis rotation in radians (0 = facing -Z)
  colorHex: number;
  hasCurbs?: boolean;
  curbColorHex?: number;
  // Optional motion
  moveAxis?: THREE.Vector3;
  moveAmp?: number;
  moveSpeed?: number;
  movePhase?: number;
  // Special physics
  bounceVel?: number;
  boostDir?: THREE.Vector3;
  boostSpeed?: number;
  // Crumble state
  crumbleState?: 'idle' | 'shaking' | 'gone';
  crumbleTimer?: number;
  // Checkpoint metadata
  stageIndex?: number;
  activated?: boolean;
  beaconMat?: THREE.MeshStandardMaterial;
  beaconCrystal?: THREE.Mesh;
  mainMat?: THREE.MeshStandardMaterial;
}

export interface SweeperEntity {
  pivot: THREE.Group;
  center: THREE.Vector3;
  radius: number;
  barThickness: number;
  height: number;
  speed: number;
  angle: number;
  doubleBar: boolean;
}

export interface CoinEntity {
  mesh: THREE.Group;
  basePos: THREE.Vector3;
  collected: boolean;
  phase: number;
}

export interface GuideArrowEntity {
  mesh: THREE.Group;
  baseY: number;
  phase: number;
}

export interface TreeDescriptor {
  x: number;
  y: number;
  z: number;
  scale: number;
}

export interface ArchDescriptor {
  x: number;
  y: number;
  z: number;
  yaw: number;
  span: number;
  colorHex: number;
}

export interface IslandDescriptor {
  x: number;
  y: number;
  z: number;
  scale: number;
}

export interface BannerDescriptor {
  x: number;
  y: number;
  z: number;
  yaw: number;
  colorHex: number;
  sideSign: number;
}

export interface CloudDescriptor {
  x: number;
  y: number;
  z: number;
  puffs: number;
  driftSpeed: number;
}

export interface BuildingPartDescriptor {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  yaw: number;
  colorHex: number;
  neon?: boolean;
  glass?: boolean;
}

export interface BuiltCourse {
  group: THREE.Group;
  platforms: PlatformEntity[];
  sweepers: SweeperEntity[];
  coins: CoinEntity[];
  guideArrows: GuideArrowEntity[];
  checkpoints: Map<number, CheckpointData>;
  minimapPoints: MinimapPoint[];
  minimapBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  clouds: THREE.Group[];
  flags: THREE.Mesh[];
  crownTrophy: THREE.Group;
  ocean: THREE.Mesh;
  skyMesh: THREE.Mesh;
  lavaMaterials: THREE.MeshStandardMaterial[];
  boostMaterials: THREE.MeshStandardMaterial[];
  spawnPos: THREE.Vector3;
  spawnYaw: number;
  finishPos: THREE.Vector3;
  crownBaseY: number;
  totalPathLength: number;
  // Structured scenery & building records for 1:1 Roblox Studio Luau export
  treeData: TreeDescriptor[];
  archData: ArchDescriptor[];
  islandData: IslandDescriptor[];
  bannerData: BannerDescriptor[];
  cloudData: CloudDescriptor[];
  buildingParts: BuildingPartDescriptor[];
  dispose: () => void;
}

function forwardFromYaw(yaw: number): THREE.Vector3 {
  return new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
}

function rightFromYaw(yaw: number): THREE.Vector3 {
  return new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
}

export function buildObbyCourse(textures: ProceduralTextureLibrary): BuiltCourse {
  const group = new THREE.Group();
  const platforms: PlatformEntity[] = [];
  const sweepers: SweeperEntity[] = [];
  const coins: CoinEntity[] = [];
  const guideArrows: GuideArrowEntity[] = [];
  const checkpoints = new Map<number, CheckpointData>();
  const minimapPoints: MinimapPoint[] = [];
  const clouds: THREE.Group[] = [];
  const flags: THREE.Mesh[] = [];
  const lavaMaterials: THREE.MeshStandardMaterial[] = [];
  const boostMaterials: THREE.MeshStandardMaterial[] = [];
  const extraTextures: THREE.Texture[] = [];
  const extraMaterials: THREE.Material[] = [];
  const treeData: TreeDescriptor[] = [];
  const archData: ArchDescriptor[] = [];
  const islandData: IslandDescriptor[] = [];
  const bannerData: BannerDescriptor[] = [];
  const cloudData: CloudDescriptor[] = [];
  const buildingParts: BuildingPartDescriptor[] = [];

  const registerTex = (t: THREE.Texture) => {
    extraTextures.push(t);
    return t;
  };
  const registerMat = <T extends THREE.Material>(m: T): T => {
    extraMaterials.push(m);
    return m;
  };

  // Helper: stud plastic material
  const makeStudMat = (
    color: number,
    w: number,
    d: number,
    opts?: {
      roughness?: number;
      metalness?: number;
      emissive?: number;
      emissiveIntensity?: number;
      transparent?: boolean;
      opacity?: number;
    },
  ) => {
    const repX = Math.max(1, w / 2.2);
    const repY = Math.max(1, d / 2.2);
    const map = registerTex(cloneRepeatedTexture(textures.studMap, repX, repY));
    const bump = registerTex(cloneRepeatedTexture(textures.studBump, repX, repY));
    return registerMat(
      new THREE.MeshStandardMaterial({
        color,
        map,
        bumpMap: bump,
        bumpScale: 0.12,
        roughness: opts?.roughness ?? 0.34,
        metalness: opts?.metalness ?? 0.08,
        emissive: opts?.emissive ?? 0x000000,
        emissiveIntensity: opts?.emissiveIntensity ?? 0,
        transparent: opts?.transparent ?? false,
        opacity: opts?.opacity ?? 1,
      }),
    );
  };

  // Core platform builder supporting yaw rotation & optional neon side curbs
  const addPlatform = (
    id: string,
    kind: PlatformKind,
    x: number,
    topY: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    yaw = 0,
    extra: Partial<PlatformEntity> = {},
  ): PlatformEntity => {
    const container = new THREE.Group();
    const cy = topY - h / 2;
    container.position.set(x, cy, z);
    container.rotation.y = yaw;

    let mainMat: THREE.MeshStandardMaterial;
    if (kind === 'lava') {
      const lMap = registerTex(cloneRepeatedTexture(textures.lavaMap, Math.max(1, w / 3.5), Math.max(1, d / 3.5)));
      mainMat = registerMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: lMap,
          emissive: 0xea580c,
          emissiveMap: lMap,
          emissiveIntensity: 1.05,
          roughness: 0.35,
          metalness: 0.05,
        }),
      );
      lavaMaterials.push(mainMat);
    } else if (kind === 'kill') {
      mainMat = registerMat(
        new THREE.MeshStandardMaterial({
          color: 0xff1e42,
          emissive: 0xdc2626,
          emissiveIntensity: 0.85,
          roughness: 0.18,
          metalness: 0.2,
        }),
      );
      lavaMaterials.push(mainMat);
    } else if (kind === 'boost') {
      const bMap = registerTex(cloneRepeatedTexture(textures.boostChevronMap, Math.max(1, w / 3), Math.max(1, d / 4)));
      mainMat = registerMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: bMap,
          emissive: 0x0284c7,
          emissiveIntensity: 0.45,
          roughness: 0.22,
          metalness: 0.25,
        }),
      );
      boostMaterials.push(mainMat);
    } else if (kind === 'crumble') {
      mainMat = registerMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: textures.crumbleMap,
          roughness: 0.65,
          metalness: 0.05,
        }),
      );
    } else if (kind === 'ice') {
      mainMat = makeStudMat(color, w, d, {
        roughness: 0.08,
        metalness: 0.25,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.14,
        transparent: true,
        opacity: 0.9,
      });
    } else if (kind === 'bounce') {
      mainMat = makeStudMat(color, w, d, {
        roughness: 0.2,
        metalness: 0.15,
        emissive: 0x65a30d,
        emissiveIntensity: 0.28,
      });
    } else {
      mainMat = makeStudMat(color, w, d, {
        roughness: kind === 'moving' ? 0.26 : 0.36,
        metalness: kind === 'moving' ? 0.2 : 0.06,
      });
    }

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mainMat);
    body.castShadow = kind !== 'lava' && kind !== 'kill';
    body.receiveShadow = true;
    container.add(body);

    // Visual warning X cross on forbidden red kill-bricks so players instantly recognize them
    if (kind === 'kill') {
      const warnMat = registerMat(
        new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xfacc15,
          emissiveIntensity: 0.65,
          roughness: 0.25,
        }),
      );
      const barLen = Math.min(w, d) * 0.78;
      const x1 = new THREE.Mesh(new THREE.BoxGeometry(barLen, 0.12, 0.32), warnMat);
      x1.position.y = h / 2 + 0.06;
      x1.rotation.y = Math.PI / 4;
      container.add(x1);
      const x2 = new THREE.Mesh(new THREE.BoxGeometry(barLen, 0.12, 0.32), warnMat);
      x2.position.y = h / 2 + 0.06;
      x2.rotation.y = -Math.PI / 4;
      container.add(x2);
    }

    if (kind !== 'lava' && kind !== 'kill' && h >= 1.0) {
      const underMat = registerMat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(color).multiplyScalar(0.68),
          roughness: 0.68,
          metalness: 0.08,
        }),
      );
      const under = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, h * 0.35, d * 0.9), underMat);
      under.position.y = -h * 0.56;
      under.castShadow = false;
      under.receiveShadow = true;
      container.add(under);
    }

    // Optional glowing curve guardrails / edge curbs
    if (extra.hasCurbs) {
      const cCol = extra.curbColorHex ?? 0xfef08a;
      const curbMat = registerMat(
        new THREE.MeshStandardMaterial({
          color: cCol,
          emissive: cCol,
          emissiveIntensity: 0.45,
          roughness: 0.25,
          metalness: 0.35,
        }),
      );
      for (const side of [-1, 1]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, d), curbMat);
        curb.position.set(side * (w / 2 - 0.14), h / 2 + 0.18, 0);
        container.add(curb);
      }
    }

    if (kind === 'bounce') {
      const trimMat = registerMat(
        new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xeab308,
          emissiveIntensity: 0.52,
          roughness: 0.25,
          metalness: 0.4,
        }),
      );
      const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.min(w, d) * 0.34, 0.14, 10, 24), trimMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = h / 2 + 0.06;
      container.add(ring);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(Math.min(w, d) * 0.18, 0.11, 10, 20), trimMat);
      inner.rotation.x = Math.PI / 2;
      inner.position.y = h / 2 + 0.09;
      container.add(inner);
    }

    group.add(container);

    const entity: PlatformEntity = {
      id,
      kind,
      mesh: container,
      basePos: new THREE.Vector3(x, cy, z),
      pos: new THREE.Vector3(x, cy, z),
      prevPos: new THREE.Vector3(x, cy, z),
      half: new THREE.Vector3(w / 2, h / 2, d / 2),
      yaw,
      colorHex: color,
      mainMat,
      ...extra,
    };
    platforms.push(entity);
    return entity;
  };

  // Helper: floating golden chevron guide arrow pointing along yaw
  const arrowMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      roughness: 0.22,
      metalness: 0.35,
    }),
  );
  const addGuideArrow = (x: number, y: number, z: number, yaw: number, phase = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 1.35), arrowMat);
    left.position.set(-0.42, 0, 0.25);
    left.rotation.y = -Math.PI / 4;
    g.add(left);
    const right = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 1.35), arrowMat);
    right.position.set(0.42, 0, 0.25);
    right.rotation.y = Math.PI / 4;
    g.add(right);
    group.add(g);
    guideArrows.push({ mesh: g, baseY: y, phase });
  };

  // Helper: architectural building part (synced 1:1 to Roblox Studio export!)
  const addBldgBox = (
    x: number,
    centerY: number,
    z: number,
    w: number,
    h: number,
    d: number,
    colorHex: number,
    yaw = 0,
    opts?: { neon?: boolean; glass?: boolean },
  ) => {
    const mat = registerMat(
      new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: opts?.glass ? 0.08 : opts?.neon ? 0.2 : 0.48,
        metalness: opts?.glass ? 0.3 : opts?.neon ? 0.25 : 0.1,
        emissive: opts?.neon ? colorHex : 0x000000,
        emissiveIntensity: opts?.neon ? 0.72 : 0,
        transparent: opts?.glass ?? false,
        opacity: opts?.glass ? 0.55 : 1,
      }),
    );
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, centerY, z);
    mesh.rotation.y = yaw;
    mesh.castShadow = !opts?.glass && !opts?.neon;
    mesh.receiveShadow = true;
    group.add(mesh);
    buildingParts.push({
      x,
      y: centerY,
      z,
      w,
      h,
      d,
      yaw,
      colorHex,
      neon: opts?.neon,
      glass: opts?.glass,
    });
  };

  // Helper: Lantern post (pedestal + pole + glowing cap)
  const addLantern = (x: number, baseY: number, z: number, colorHex = 0xfef08a) => {
    addBldgBox(x, baseY + 0.25, z, 0.75, 0.5, 0.75, 0x334155);
    addBldgBox(x, baseY + 2.1, z, 0.32, 3.2, 0.32, 0x1e293b);
    addBldgBox(x, baseY + 3.9, z, 0.85, 0.75, 0.85, colorHex, 0, { neon: true });
    addBldgBox(x, baseY + 4.4, z, 1.15, 0.22, 1.15, 0x1e293b);
  };

  // Helper: Cozy Watchtower / Pavillon building
  const addWatchtower = (x: number, baseY: number, z: number, yaw = 0, roofColor = 0xef4444) => {
    const f = forwardFromYaw(yaw);
    const r = rightFromYaw(yaw);
    const placeLocal = (lx: number, ly: number, lz: number, w: number, h: number, d: number, col: number, opts?: { neon?: boolean; glass?: boolean }) => {
      addBldgBox(
        x + r.x * lx + f.x * lz,
        baseY + ly,
        z + r.z * lx + f.z * lz,
        w,
        h,
        d,
        col,
        yaw,
        opts,
      );
    };
    // Foundation plinth
    placeLocal(0, 0.45, 0, 4.4, 0.9, 4.4, 0x64748b);
    // Four corner stone pillars
    for (const sx of [-1.65, 1.65]) {
      for (const sz of [-1.65, 1.65]) {
        placeLocal(sx, 3.2, sz, 0.65, 4.6, 0.65, 0xf8fafc);
      }
    }
    // Lower wall wainscot & glowing glass windows
    placeLocal(0, 1.9, 0, 3.3, 2.0, 3.3, 0xe2e8f0);
    placeLocal(0, 3.7, 0, 3.1, 1.8, 3.1, 0x38bdf8, { glass: true });
    // Stepped wooden/terracotta pagoda roof
    placeLocal(0, 5.5, 0, 5.2, 0.6, 5.2, roofColor);
    placeLocal(0, 6.2, 0, 3.8, 0.75, 3.8, roofColor);
    placeLocal(0, 6.9, 0, 2.1, 0.7, 2.1, roofColor);
    // Golden finial beacon
    placeLocal(0, 7.6, 0, 0.6, 0.85, 0.6, 0xfacc15, { neon: true });
  };

  // Helper: Decorative sky archway framing curved entrances
  const addSkyArch = (x: number, topY: number, z: number, yaw: number, span = 7.4, color = 0xfef08a) => {
    archData.push({ x, y: topY, z, yaw, span, colorHex: color });
    const arch = new THREE.Group();
    arch.position.set(x, topY, z);
    arch.rotation.y = yaw;
    const mat = registerMat(
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.25,
        roughness: 0.28,
        metalness: 0.35,
      }),
    );
    const pillarMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.2 }));
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.75, 6.2, 0.75), pillarMat);
      p.position.set(s * (span / 2), 3.1, 0);
      p.castShadow = true;
      arch.add(p);
      const glow = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.65, 0.9), mat);
      glow.position.set(s * (span / 2), 5.6, 0);
      arch.add(glow);
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(span + 1.1, 0.7, 0.95), mat);
    top.position.set(0, 6.35, 0);
    top.castShadow = true;
    arch.add(top);
    group.add(arch);
  };

  // Helper: Multi-part Checkpoint Arch facing `yaw`
  const addCheckpoint = (stageIndex: number, x: number, topY: number, z: number, yaw: number, color = 0x334155) => {
    addPlatform(`cp_base_${stageIndex}`, 'solid', x, topY, z, 11.5, 2.2, 9.5, color, yaw);

    const cpGroup = new THREE.Group();
    cpGroup.position.set(x, topY, z);
    cpGroup.rotation.y = yaw;
    group.add(cpGroup);

    const padMat = registerMat(
      new THREE.MeshStandardMaterial({
        map: textures.checkerMap,
        roughness: 0.32,
        metalness: 0.15,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    const pad = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.14, 4.8), padMat);
    pad.position.set(0, 0.07, 0);
    pad.receiveShadow = true;
    cpGroup.add(pad);

    const pillarMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.2 }));
    const beaconMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: stageIndex === 1 ? 0x10b981 : 0x38bdf8,
        emissive: stageIndex === 1 ? 0x059669 : 0x0284c7,
        emissiveIntensity: 0.65,
        roughness: 0.18,
        metalness: 0.4,
      }),
    );

    for (const side of [-1, 1]) {
      const px = side * 3.6;
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 1.1), pillarMat);
      base.position.set(px, 0.35, 0);
      base.castShadow = true;
      cpGroup.add(base);

      const post = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.1, 0.65), pillarMat);
      post.position.set(px, 2.4, 0);
      post.castShadow = true;
      cpGroup.add(post);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.55, 0.78), beaconMat);
      stripe.position.set(px, 3.85, 0);
      cpGroup.add(stripe);
    }

    const bar = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.55, 0.75), pillarMat);
    bar.position.set(0, 4.55, 0);
    bar.castShadow = true;
    cpGroup.add(bar);

    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), beaconMat);
    crystal.position.set(0, 5.75, 0);
    crystal.castShadow = true;
    cpGroup.add(crystal);

    checkpoints.set(stageIndex, { pos: new THREE.Vector3(x, topY + 0.3, z), yaw });

    const cpEntity: PlatformEntity = {
      id: `checkpoint_${stageIndex}`,
      kind: 'checkpoint',
      mesh: pad,
      basePos: new THREE.Vector3(x, topY + 0.07, z),
      pos: new THREE.Vector3(x, topY + 0.07, z),
      prevPos: new THREE.Vector3(x, topY + 0.07, z),
      half: new THREE.Vector3(3.0, 1.5, 3.0),
      yaw,
      colorHex: color,
      stageIndex,
      activated: stageIndex === 1,
      beaconMat,
      beaconCrystal: crystal,
    };
    platforms.push(cpEntity);
  };

  // Coin pool & builder
  let coinIdx = 0;
  const coinRimMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      metalness: 0.88,
      roughness: 0.16,
      emissive: 0xa16207,
      emissiveIntensity: 0.28,
    }),
  );
  const coinCoreMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      metalness: 0.7,
      roughness: 0.22,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.2,
    }),
  );
  const coinRimGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.16, 16);
  coinRimGeo.rotateX(Math.PI / 2);
  const coinStarGeo = new THREE.BoxGeometry(0.32, 0.32, 0.22);

  const addCoin = (x: number, y: number, z: number) => {
    const c = new THREE.Group();
    const rim = new THREE.Mesh(coinRimGeo, coinRimMat);
    rim.castShadow = true;
    c.add(rim);
    const core = new THREE.Mesh(coinStarGeo, coinCoreMat);
    core.rotation.z = Math.PI / 4;
    c.add(core);
    c.position.set(x, y, z);
    group.add(c);
    coins.push({ mesh: c, basePos: new THREE.Vector3(x, y, z), collected: false, phase: coinIdx++ * 0.42 });
  };

  // Blocky Roblox-style decorative tree
  const trunkMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.88 }));
  const leafMat1 = registerMat(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.6 }));
  const leafMat2 = registerMat(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.55 }));
  const addTree = (x: number, baseY: number, z: number, scale = 1) => {
    treeData.push({ x, y: baseY, z, scale });
    const t = new THREE.Group();
    t.position.set(x, baseY, z);
    t.scale.setScalar(scale);
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.4, 0.8), trunkMat);
    trunk.position.y = 1.2;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    t.add(trunk);
    const l1 = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.3, 2.8), leafMat1);
    l1.position.y = 2.8;
    l1.castShadow = true;
    t.add(l1);
    const l2 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.2, 2.1), leafMat2);
    l2.position.y = 3.9;
    l2.castShadow = true;
    t.add(l2);
    const l3 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 1.2), leafMat2);
    l3.position.y = 4.8;
    l3.castShadow = true;
    t.add(l3);
    group.add(t);
  };

  // Spinning hazard sweeper bar
  const hubMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.7 }));
  const capRedMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 0.6 }));
  const endDarkMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 }));
  const addSweeper = (cx: number, cy: number, cz: number, radius: number, speed: number, doubleBar = true) => {
    const pivot = new THREE.Group();
    pivot.position.set(cx, cy, cz);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 2.2, 12), hubMat);
    hub.position.y = 0.2;
    hub.castShadow = true;
    pivot.add(hub);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.3, 12), capRedMat);
    cap.position.y = 1.4;
    pivot.add(cap);

    const barTex = registerTex(cloneRepeatedTexture(textures.hazardStripeMap, radius / 1.5, 1));
    const barMat = registerMat(
      new THREE.MeshStandardMaterial({
        map: barTex,
        roughness: 0.32,
        metalness: 0.25,
        emissive: 0x991b1b,
        emissiveIntensity: 0.25,
      }),
    );
    const barLength = doubleBar ? radius * 2 : radius;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, barLength, 12), barMat);
    bar.rotation.z = Math.PI / 2;
    if (!doubleBar) bar.position.x = radius / 2;
    bar.castShadow = true;
    pivot.add(bar);

    for (const s of doubleBar ? [-1, 1] : [1]) {
      const capEnd = new THREE.Mesh(new THREE.SphereGeometry(0.54, 12, 10), endDarkMat);
      capEnd.position.x = s * radius;
      pivot.add(capEnd);
    }

    group.add(pivot);
    sweepers.push({
      pivot,
      center: new THREE.Vector3(cx, cy, cz),
      radius,
      barThickness: 0.48,
      height: cy,
      speed,
      angle: 0,
      doubleBar,
    });
  };

  // =========================================================================
  // PARAMETRIC CURVED TRACK CURSOR (Guarantees fair gaps & sweeping curves!)
  // =========================================================================
  const cur = new THREE.Vector3(0, 0, 0);
  let curYaw = 0; // radians (+turn = left/CCW, -turn = right/CW)
  let totalPathLength = 0;
  let idSeq = 1;
  let currentStage = 1;

  const trackPoint = (stage = currentStage) => {
    minimapPoints.push({ x: cur.x, z: cur.z, stage });
  };

  const advance = (dist: number, dy = 0) => {
    const f = forwardFromYaw(curYaw);
    cur.x += f.x * dist;
    cur.z += f.z * dist;
    cur.y += dy;
    totalPathLength += Math.abs(dist);
  };

  const turnDeg = (deg: number) => {
    curYaw += THREE.MathUtils.degToRad(deg);
  };

  const placeHere = (
    kind: PlatformKind,
    w: number,
    h: number,
    d: number,
    color: number,
    extra: Partial<PlatformEntity> = {},
    lateralOffset = 0,
    yOffset = 0,
  ) => {
    const r = rightFromYaw(curYaw);
    const px = cur.x + r.x * lateralOffset;
    const pz = cur.z + r.z * lateralOffset;
    const py = cur.y + yOffset;
    const ent = addPlatform(`p_${idSeq++}_${kind}`, kind, px, py, pz, w, h, d, color, curYaw, extra);
    if (kind === 'boost') {
      ent.boostDir = forwardFromYaw(curYaw);
    }
    return { ent, px, py, pz };
  };

  const placeCheckpoint = (stageIndex: number, color = 0x334155) => {
    currentStage = stageIndex;
    addCheckpoint(stageIndex, cur.x, cur.y, cur.z, curYaw, color);
    trackPoint(stageIndex);
  };

  const placeGuide = (yOffset = 2.6) => {
    addGuideArrow(cur.x, cur.y + yOffset, cur.z, curYaw, idSeq * 0.4);
  };

  // =========================================================================
  // STAGE 1: Startinsel (with Pavillon, Watchtowers & Lanterns!)
  // =========================================================================
  trackPoint(1);
  addPlatform('start_island', 'solid', 0, 0, 0, 20, 3.2, 20, 0x22c55e, 0);
  // Twin welcoming Start Watchtowers flanking the entrance arch
  addWatchtower(-7.2, 0, -6.2, 0, 0xef4444);
  addWatchtower(7.2, 0, -6.2, 0, 0x3b82f6);
  // Cozy back spawn gazebo/pavilion behind player
  addBldgBox(0, 0.35, 7.6, 8.8, 0.7, 4.4, 0x64748b);
  addBldgBox(-3.6, 2.7, 7.6, 0.6, 4.0, 0.6, 0xf8fafc);
  addBldgBox(3.6, 2.7, 7.6, 0.6, 4.0, 0.6, 0xf8fafc);
  addBldgBox(0, 4.9, 7.6, 9.6, 0.65, 5.2, 0xf59e0b);
  addBldgBox(0, 5.6, 7.6, 6.4, 0.75, 3.2, 0xd97706);
  // Glowing lanterns lighting the start plaza
  addLantern(-3.6, 0, 2.2, 0xfef08a);
  addLantern(3.6, 0, 2.2, 0xfef08a);
  addLantern(-3.8, 0, -3.0, 0x38bdf8);
  addLantern(3.8, 0, -3.0, 0x38bdf8);
  addTree(-7.6, 0, 4.8, 0.95);
  addTree(7.6, 0, 4.8, 1.1);
  addSkyArch(0, 0, -7.2, 0, 8.2, 0xfef08a);
  checkpoints.set(1, { pos: new THREE.Vector3(0, 0.35, 2.5), yaw: 0 });
  const spawnPos = new THREE.Vector3(0, 0.35, 2.5);
  advance(13.5, 0.5);
  placeHere('solid', 5.8, 1.4, 5.8, 0x3b82f6);
  addCoin(cur.x, cur.y + 1.8, cur.z);
  advance(8.2, 0.6);
  placeHere('solid', 5.6, 1.4, 5.6, 0x60a5fa);
  addCoin(cur.x, cur.y + 1.8, cur.z);

  // =========================================================================
  // STAGE 2: Smaragd-Kurve (Sweeping Right 80° Curve!)
  // =========================================================================
  advance(9.2, 0.4);
  placeCheckpoint(2, 0x0f766e);
  placeGuide(2.8);
  const s2Colors = [0x10b981, 0x34d399, 0x22c55e, 0x14b8a6, 0x06b6d4];
  for (let i = 0; i < 5; i++) {
    turnDeg(-16); // smooth sweeping right curve
    advance(i === 0 ? 9.5 : 8.2, 0.35);
    placeHere('solid', 5.4, 1.4, 5.4, s2Colors[i], { hasCurbs: true, curbColorHex: 0xa7f3d0 });
    addCoin(cur.x, cur.y + 1.8, cur.z);
    trackPoint(2);
  }

  // =========================================================================
  // STAGE 3: Lava-Brücke (Straight -> Soft Left Bend)
  // =========================================================================
  advance(9.6, 0.2);
  placeCheckpoint(3, 0x334155);
  for (let i = 0; i < 3; i++) {
    turnDeg(i === 0 ? 12 : 18);
    advance(i === 0 ? 8.8 : 5.2, 0);
    placeHere('solid', 8.5, 1.5, 4.8, 0x475569);
    advance(4.8, 0.16);
    placeHere('lava', 8.5, 1.4, 4.0, 0xf97316);
    addCoin(cur.x, cur.y + 2.5, cur.z);
    trackPoint(3);
  }
  advance(5.0, -0.16);
  placeHere('solid', 8.5, 1.5, 5.0, 0x475569);

  // =========================================================================
  // STAGE 4: Himmels-S-Kurve (Dramatic Left-Right S-Bend!)
  // =========================================================================
  advance(9.5, 0.3);
  placeCheckpoint(4, 0x4f46e5);
  placeGuide(2.8);
  const sCurveTurns = [28, 28, 22, -26, -32, -28, 18];
  const sCurveColors = [0x818cf8, 0xa855f7, 0xec4899, 0xf43f5e, 0xfb923c, 0xfacc15, 0x34d399];
  sCurveTurns.forEach((deg, i) => {
    turnDeg(deg);
    advance(i === 0 ? 9.4 : 8.0, 0.35);
    placeHere('solid', 5.2, 1.3, 5.2, sCurveColors[i], { hasCurbs: true, curbColorHex: 0xffffff });
    addCoin(cur.x, cur.y + 1.8, cur.z);
    trackPoint(4);
  });

  // =========================================================================
  // STAGE 5: Bewegende Bögen (Moving Platforms Along a Curve!)
  // =========================================================================
  advance(9.6, 0.3);
  placeCheckpoint(5, 0x1d4ed8);
  turnDeg(-20);
  advance(10.0, 0.4);
  placeHere('moving', 5.8, 1.2, 5.4, 0x38bdf8, {
    moveAxis: rightFromYaw(curYaw),
    moveAmp: 4.2,
    moveSpeed: 1.55,
    movePhase: 0,
  });
  addCoin(cur.x, cur.y + 1.9, cur.z);
  trackPoint(5);
  turnDeg(-20);
  advance(10.0, 0.6);
  placeHere('moving', 5.8, 1.2, 5.4, 0x818cf8, {
    moveAxis: rightFromYaw(curYaw),
    moveAmp: 4.6,
    moveSpeed: 1.75,
    movePhase: Math.PI,
  });
  addCoin(cur.x, cur.y + 1.9, cur.z);
  trackPoint(5);
  turnDeg(25);
  advance(10.0, 0.8);
  placeHere('moving', 5.8, 1.2, 5.4, 0xa855f7, {
    moveAxis: new THREE.Vector3(0, 1, 0),
    moveAmp: 1.7,
    moveSpeed: 1.85,
    movePhase: 0.6,
  });
  addCoin(cur.x, cur.y + 3.2, cur.z);
  trackPoint(5);

  // =========================================================================
  // STAGE 6: Sprungfeder-Schlucht (Curved Bounce Canyon!)
  // =========================================================================
  advance(10.2, 0.3);
  placeCheckpoint(6, 0x4d7c0f);
  turnDeg(-25);
  advance(8.6, 0.1);
  placeHere('bounce', 5.4, 1.1, 5.4, 0x84cc16, { bounceVel: 22.0 });
  {
    const f = forwardFromYaw(curYaw);
    addCoin(cur.x + f.x * 5, cur.y + 4.4, cur.z + f.z * 5);
    addCoin(cur.x + f.x * 9.5, cur.y + 6.2, cur.z + f.z * 9.5);
  }
  advance(14.5, 3.3);
  placeHere('solid', 7.8, 1.6, 7.2, 0x10b981);
  trackPoint(6);
  turnDeg(-32); // sweep right in mid-air!
  placeGuide(2.6);
  advance(8.0, 0.2);
  placeHere('bounce', 5.2, 1.1, 5.2, 0xa3e635, { bounceVel: 23.0 });
  {
    const f = forwardFromYaw(curYaw);
    addCoin(cur.x + f.x * 5.2, cur.y + 4.9, cur.z + f.z * 5.2);
    addCoin(cur.x + f.x * 10.2, cur.y + 6.8, cur.z + f.z * 10.2);
  }

  // =========================================================================
  // STAGE 7: Drehwalze (Spinning Sweeper Arena)
  // =========================================================================
  advance(15.2, 3.3);
  placeCheckpoint(7, 0x7c2d12);
  advance(15.5, 0);
  placeHere('solid', 19.0, 1.8, 19.0, 0xfbbf24, { hasCurbs: true, curbColorHex: 0xfef08a });
  addSweeper(cur.x, cur.y + 1.05, cur.z, 9.1, 1.6, true);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addCoin(cur.x + Math.cos(a) * 6.2, cur.y + 1.7, cur.z + Math.sin(a) * 6.2);
  }
  trackPoint(7);

  // =========================================================================
  // STAGE 8: Bröckel-Bogen (90° Left Hairpin of Crumbling Blocks!)
  // =========================================================================
  turnDeg(22);
  advance(15.5, 0);
  placeCheckpoint(8, 0x881337);
  placeGuide(2.8);
  for (let i = 0; i < 5; i++) {
    turnDeg(20); // sweeps 100° left!
    advance(i === 0 ? 8.8 : 7.4, 0.35);
    placeHere('crumble', 4.6, 1.2, 4.6, 0xfb7185, { crumbleState: 'idle', crumbleTimer: 0 });
    addCoin(cur.x, cur.y + 1.8, cur.z);
    trackPoint(8);
  }

  // =========================================================================
  // STAGE 9: Turbo-Steilkurve (High-Speed Curved Boost Highway!)
  // =========================================================================
  advance(9.0, 0.2);
  placeCheckpoint(9, 0x0369a1);
  addSkyArch(cur.x, cur.y, cur.z, curYaw, 8.2, 0x38bdf8);
  for (let i = 0; i < 6; i++) {
    turnDeg(-18); // sweeping 108° banked highway right turn!
    advance(i === 0 ? 9.6 : 9.0, 0.15);
    placeHere('boost', 7.4, 1.2, 9.8, 0x0ea5e9, {
      boostSpeed: 26,
      hasCurbs: true,
      curbColorHex: 0x38bdf8,
    });
    addCoin(cur.x, cur.y + 1.8, cur.z);
    trackPoint(9);
  }
  advance(9.5, 0);
  placeHere('solid', 7.8, 1.5, 6.8, 0x0284c7);

  // =========================================================================
  // STAGE 10: Schwebende Säulen (Rising Diagonal Curved Pillars)
  // =========================================================================
  advance(9.2, 0.2);
  placeCheckpoint(10, 0x6d28d9);
  const colColors = [0xc084fc, 0xa855f7, 0x8b5cf6, 0x6366f1, 0x3b82f6];
  for (let i = 0; i < 5; i++) {
    turnDeg(15);
    advance(i === 0 ? 9.0 : 7.8, 1.15);
    placeHere('solid', 5.0, 4.4, 5.0, colColors[i], {}, (i % 2 === 0 ? -1 : 1) * 1.4);
    const r = rightFromYaw(curYaw);
    addCoin(cur.x + r.x * (i % 2 === 0 ? -1.4 : 1.4), cur.y + 1.8, cur.z + r.z * (i % 2 === 0 ? -1.4 : 1.4));
    trackPoint(10);
  }

  // =========================================================================
  // STAGE 11: Doppel-Walze (Twin Arenas With Angled Connector!)
  // =========================================================================
  advance(9.2, 0.1);
  placeCheckpoint(11, 0xbe123c);
  advance(15.2, 0);
  placeHere('solid', 17.5, 1.8, 17.5, 0xf97316, { hasCurbs: true, curbColorHex: 0xfed7aa });
  addSweeper(cur.x, cur.y + 1.05, cur.z, 8.4, 1.85, true);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    addCoin(cur.x + Math.cos(a) * 5.6, cur.y + 1.7, cur.z + Math.sin(a) * 5.6);
  }
  trackPoint(11);
  turnDeg(-32);
  advance(18.8, 0);
  placeHere('solid', 17.5, 1.8, 17.5, 0xef4444, { hasCurbs: true, curbColorHex: 0xfecaca });
  addSweeper(cur.x, cur.y + 1.05, cur.z, 8.4, -2.1, true);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5;
    addCoin(cur.x + Math.cos(a) * 5.6, cur.y + 1.7, cur.z + Math.sin(a) * 5.6);
  }
  trackPoint(11);

  // =========================================================================
  // STAGE 12: Lava-Labyrinth (Wide Magma Lake + Angled Safe Pads)
  // =========================================================================
  advance(15.2, 0);
  placeCheckpoint(12, 0x991b1b);
  advance(20.5, -0.3);
  placeHere('lava', 18.0, 1.6, 31.0, 0xf97316);
  {
    const f = forwardFromYaw(curYaw);
    const r = rightFromYaw(curYaw);
    const offsets: [number, number][] = [
      [-4.0, -10.5],
      [3.8, -5.5],
      [-0.2, -0.5],
      [-4.2, 4.8],
      [3.6, 9.8],
    ];
    offsets.forEach(([lat, along], i) => {
      const px = cur.x + r.x * lat + f.x * along;
      const pz = cur.z + r.z * lat + f.z * along;
      addPlatform(`s12_safe_${i}`, 'solid', px, cur.y + 0.9, pz, 4.8, 1.4, 4.8, i % 2 === 0 ? 0x334155 : 0x475569, curYaw);
      addCoin(px, cur.y + 2.6, pz);
    });
  }
  advance(15.5, 0.3);
  trackPoint(12);

  // =========================================================================
  // STAGE 13: Serpentinen-Pass (Sharp Switchback Z-Curves!)
  // =========================================================================
  advance(6.2, 0.3);
  placeCheckpoint(13, 0x0f766e);
  placeGuide(2.8);
  const zigAngles = [-38, 0, 74, 0, -76, 0, 40];
  zigAngles.forEach((deg, i) => {
    turnDeg(deg);
    advance(i === 0 ? 9.2 : 7.8, 0.3);
    placeHere('solid', 5.4, 1.4, 6.2, i % 2 === 0 ? 0x14b8a6 : 0x06b6d4, {
      hasCurbs: true,
      curbColorHex: 0x99f6e4,
    });
    addCoin(cur.x, cur.y + 1.8, cur.z);
    trackPoint(13);
  });

  // =========================================================================
  // STAGE 14: Super-Sprung-Türme (Curved Vertical Bounce Climb)
  // =========================================================================
  advance(9.4, 0.3);
  placeCheckpoint(14, 0x4d7c0f);
  for (let i = 0; i < 3; i++) {
    if (i > 0) turnDeg(-32);
    advance(i === 0 ? 8.6 : 8.0, 0.2);
    placeHere('bounce', 5.4, 1.2, 5.4, i === 2 ? 0xfacc15 : 0x84cc16, { bounceVel: 24.5 + i * 0.6 });
    const f = forwardFromYaw(curYaw);
    addCoin(cur.x + f.x * 5.2, cur.y + 5.2, cur.z + f.z * 5.2);
    addCoin(cur.x + f.x * 10.0, cur.y + 7.2, cur.z + f.z * 10.0);
    if (i < 2) {
      advance(14.5, 4.8);
      placeHere('solid', 8.2, 3.0, 8.2, i === 0 ? 0x10b981 : 0x14b8a6);
      trackPoint(14);
    }
  }
  advance(15.2, 4.8);

  // =========================================================================
  // STAGE 15: Gletscher-Slalom (Sleek Translucent Ice Curves!)
  // =========================================================================
  placeCheckpoint(15, 0x0284c7);
  placeGuide(2.8);
  const iceTurns = [26, 22, -40, -24, 34, 16];
  iceTurns.forEach((deg, i) => {
    turnDeg(deg);
    advance(i === 0 ? 9.5 : 8.4, 0.15);
    placeHere('ice', 5.0, 1.2, 7.6, 0x7dd3fc, { hasCurbs: true, curbColorHex: 0xe0f2fe });
    addCoin(cur.x, cur.y + 1.8, cur.z);
    trackPoint(15);
  });

  // =========================================================================
  // STAGE 16: Bröckel-Sprint (Boost Highway into Curved Crumble Chain!)
  // =========================================================================
  advance(9.4, 0.2);
  placeCheckpoint(16, 0x9f1239);
  advance(9.8, 0.1);
  placeHere('boost', 7.0, 1.2, 10.2, 0x0ea5e9, { boostSpeed: 26, hasCurbs: true, curbColorHex: 0xbae6fd });
  addCoin(cur.x, cur.y + 1.8, cur.z);
  for (let i = 0; i < 4; i++) {
    turnDeg(16);
    advance(i === 0 ? 9.2 : 7.6, 0.25);
    placeHere('crumble', 4.8, 1.2, 4.8, 0xfb7185, { crumbleState: 'idle', crumbleTimer: 0 });
    addCoin(cur.x, cur.y + 1.8, cur.z);
    trackPoint(16);
  }

  // =========================================================================
  // STAGE 17: Vulkan-Bogen (Dramatic Curved Lava Bridge + Boost!)
  // =========================================================================
  advance(9.2, 0.2);
  placeCheckpoint(17, 0xb91c1c);
  for (let i = 0; i < 3; i++) {
    turnDeg(-24);
    advance(i === 0 ? 9.2 : 5.4, 0.15);
    placeHere('solid', 7.8, 1.4, 5.2, 0x334155, { hasCurbs: true, curbColorHex: 0xf97316 });
    advance(4.6, 0.18);
    placeHere('lava', 7.8, 1.4, 3.8, 0xf97316);
    addCoin(cur.x, cur.y + 2.5, cur.z);
    trackPoint(17);
  }
  advance(5.0, -0.18);
  placeHere('boost', 7.2, 1.3, 8.2, 0x0ea5e9, { boostSpeed: 26, hasCurbs: true, curbColorHex: 0xfacc15 });

  // =========================================================================
  // STAGE 18: Himmels-Spirale (EPIC 280° CLIMBING CORKSCREW!)
  // =========================================================================
  advance(10.0, 0.3);
  placeCheckpoint(18, 0x6d28d9);
  addSkyArch(cur.x, cur.y, cur.z, curYaw, 8.2, 0xc084fc);
  placeGuide(3.0);
  const spiralPalette = [0xa855f7, 0x9333ea, 0x7c3aed, 0x6366f1, 0x3b82f6, 0x0ea5e9, 0x06b6d4, 0x10b981, 0x84cc16, 0xfacc15];
  for (let i = 0; i < 10; i++) {
    turnDeg(28); // 280° sweeping upward rainbow corkscrew!
    advance(i === 0 ? 9.2 : 7.6, 1.05);
    placeHere('solid', 5.6, 1.4, 6.2, spiralPalette[i], {
      hasCurbs: true,
      curbColorHex: 0xffffff,
    });
    addCoin(cur.x, cur.y + 1.85, cur.z);
    trackPoint(18);
  }

  // =========================================================================
  // STAGE 19: Laser-Haarnadel (180° Sweeping Twin-Sweeper Bridge!)
  // =========================================================================
  advance(9.5, 0.3);
  placeCheckpoint(19, 0x4338ca);
  advance(12.2, 0.2);
  placeHere('solid', 14.5, 1.7, 14.5, 0x9333ea, { hasCurbs: true, curbColorHex: 0xe879f9 });
  addSweeper(cur.x, cur.y + 1.05, cur.z, 6.9, 2.05, true);
  addCoin(cur.x, cur.y + 2.4, cur.z);
  trackPoint(19);
  turnDeg(-45);
  advance(13.8, 0.2);
  placeHere('solid', 14.5, 1.7, 14.5, 0x7e22ce, { hasCurbs: true, curbColorHex: 0xc084fc });
  addSweeper(cur.x, cur.y + 1.05, cur.z, 6.9, -2.25, true);
  trackPoint(19);
  turnDeg(-45);
  advance(12.2, 0.4);
  placeHere('bounce', 6.2, 1.3, 6.2, 0xfacc15, { bounceVel: 26.0 });
  {
    const f = forwardFromYaw(curYaw);
    addCoin(cur.x + f.x * 5.2, cur.y + 5.6, cur.z + f.z * 5.2);
    addCoin(cur.x + f.x * 10.0, cur.y + 7.6, cur.z + f.z * 10.0);
  }

  // =========================================================================
  // STAGE 20: Wolken-Festung (GRAND MIDPOINT SKY CASTLE!)
  // =========================================================================
  advance(16.8, 4.6);
  {
    const f20 = forwardFromYaw(curYaw);
    const r20 = rightFromYaw(curYaw);
    const cx = cur.x + f20.x * 7.5;
    const cz = cur.z + f20.z * 7.5;
    const cy = cur.y;
    addPlatform('castle_courtyard', 'solid', cx, cy, cz, 24.0, 3.2, 22.0, 0x38bdf8, curYaw, {
      hasCurbs: true,
      curbColorHex: 0xfef08a,
    });
    // 4 Corner Watchtowers framing the midpoint Sky Castle
    for (const [lat, along, rc] of [
      [-9.2, -7.8, 0x3b82f6],
      [9.2, -7.8, 0xef4444],
      [-9.2, 7.8, 0xa855f7],
      [9.2, 7.8, 0x10b981],
    ] as const) {
      addWatchtower(cx + r20.x * lat + f20.x * along, cy, cz + r20.z * lat + f20.z * along, curYaw, rc);
    }
    // Castle entrance & exit sky arches + lanterns
    addSkyArch(cx - f20.x * 9.5, cy, cz - f20.z * 9.5, curYaw, 9.2, 0xfef08a);
    addSkyArch(cx + f20.x * 9.5, cy, cz + f20.z * 9.5, curYaw, 9.2, 0x38bdf8);
    for (const lat of [-4.6, 4.6]) {
      addLantern(cx + r20.x * lat, cy, cz + r20.z * lat, 0x38bdf8);
      addTree(cx + r20.x * (lat * 1.45) + f20.x * 0.4, cy, cz + r20.z * (lat * 1.45) + f20.z * 0.4, 0.95);
    }
    addCoin(cx - r20.x * 3.0, cy + 1.8, cz - r20.z * 3.0);
    addCoin(cx + r20.x * 3.0, cy + 1.8, cz + r20.z * 3.0);
    advance(7.5, 0);
    placeCheckpoint(20, 0x0284c7);
    advance(12.2, 0.2);
  }

  // =========================================================================
  // STAGE 21: Verbotene Platten (Safe tiles vs Glowing Red KILL-BRICKS!)
  // =========================================================================
  placeCheckpoint(21, 0xdc2626);
  placeGuide(2.8);
  const safePattern21 = [0, 1, -1, 0, 1];
  safePattern21.forEach((safeLane, i) => {
    advance(i === 0 ? 9.5 : 6.6, 0.15);
    for (const lane of [-1, 0, 1]) {
      const isSafe = lane === safeLane;
      placeHere(
        isSafe ? 'solid' : 'kill',
        4.6,
        1.25,
        4.6,
        isSafe ? 0x22c55e : 0xff1e42,
        {},
        lane * 5.2,
      );
      if (isSafe) {
        const r = rightFromYaw(curYaw);
        addCoin(cur.x + r.x * lane * 5.2, cur.y + 1.8, cur.z + r.z * lane * 5.2);
      }
    }
    trackPoint(21);
  });

  // =========================================================================
  // STAGE 22: Regenbogen-Kurve (120° Sweeping Rainbow Curve!)
  // =========================================================================
  advance(9.2, 0.25);
  placeCheckpoint(22, 0xea580c);
  const rbColors = [0xef4444, 0xf97316, 0xfacc15, 0x22c55e, 0x0ea5e9, 0xa855f7];
  rbColors.forEach((col, i) => {
    turnDeg(20); // 120° grand curve!
    advance(i === 0 ? 9.0 : 7.8, 0.45);
    placeHere('solid', 5.8, 1.35, 6.2, col, { hasCurbs: true, curbColorHex: 0xffffff });
    addCoin(cur.x, cur.y + 1.8, cur.z);
    trackPoint(22);
  });

  // =========================================================================
  // STAGE 23: Eis-Serpentinen (Slippery Ice S-Bends!)
  // =========================================================================
  advance(9.4, 0.2);
  placeCheckpoint(23, 0x0284c7);
  placeGuide(2.8);
  [28, 22, -46, -26, 40, 22, -24].forEach((deg, i) => {
    turnDeg(deg);
    advance(i === 0 ? 9.2 : 8.2, 0.15);
    placeHere('ice', 5.0, 1.2, 7.2, 0x7dd3fc, { hasCurbs: true, curbColorHex: 0xe0f2fe });
    addCoin(cur.x, cur.y + 1.8, cur.z);
    trackPoint(23);
  });

  // =========================================================================
  // STAGE 24: Magma-Zickzack (Angled Solid & Forbidden Kill/Lava Strips!)
  // =========================================================================
  advance(9.4, 0.2);
  placeCheckpoint(24, 0xb91c1c);
  [-32, 64, -64, 64, -32].forEach((deg, i) => {
    turnDeg(deg);
    advance(i === 0 ? 9.0 : 5.4, 0.2);
    placeHere('solid', 7.4, 1.4, 4.8, 0x334155, { hasCurbs: true, curbColorHex: 0xf97316 });
    advance(4.2, 0.1);
    placeHere(i % 2 === 0 ? 'lava' : 'kill', 7.4, 1.35, 3.4, 0xff1e42);
    addCoin(cur.x, cur.y + 2.4, cur.z);
    trackPoint(24);
  });
  advance(5.0, -0.1);

  // =========================================================================
  // STAGE 25: Triple-Walze (Three Linked Sweeper Arenas!)
  // =========================================================================
  advance(6.5, 0.2);
  placeCheckpoint(25, 0x7e22ce);
  for (let i = 0; i < 3; i++) {
    if (i > 0) turnDeg(-28);
    advance(i === 0 ? 12.2 : 14.0, 0.25);
    placeHere('solid', 14.0, 1.7, 14.0, i === 1 ? 0xa855f7 : 0x7c3aed, {
      hasCurbs: true,
      curbColorHex: 0xf0abfc,
    });
    addSweeper(cur.x, cur.y + 1.05, cur.z, 6.7, (i % 2 === 0 ? 1 : -1) * (1.95 + i * 0.2), true);
    addCoin(cur.x, cur.y + 2.5, cur.z);
    trackPoint(25);
  }

  // =========================================================================
  // STAGE 26: Katapult-Kamm (Curved Ridge of Bounce Pads!)
  // =========================================================================
  advance(12.2, 0.3);
  placeCheckpoint(26, 0x4d7c0f);
  for (let i = 0; i < 4; i++) {
    if (i > 0) turnDeg(26);
    advance(i === 0 ? 8.6 : 8.2, 0.2);
    placeHere('bounce', 5.6, 1.2, 5.6, i === 3 ? 0xfacc15 : 0x84cc16, { bounceVel: 25 + i * 0.5 });
    const f = forwardFromYaw(curYaw);
    addCoin(cur.x + f.x * 5.0, cur.y + 5.2, cur.z + f.z * 5.0);
    if (i < 3) {
      advance(14.5, 4.4);
      placeHere('solid', 7.8, 2.6, 7.8, 0x10b981);
      trackPoint(26);
    }
  }
  advance(15.2, 4.4);

  // =========================================================================
  // STAGE 27: Donner-Boost (High-Speed 90° Curved Boost Highway!)
  // =========================================================================
  placeCheckpoint(27, 0x0369a1);
  placeGuide(2.8);
  for (let i = 0; i < 5; i++) {
    turnDeg(-18);
    advance(i === 0 ? 9.6 : 9.4, 0.15);
    placeHere('boost', 7.0, 1.25, 9.8, 0x0ea5e9, {
      boostSpeed: 28,
      hasCurbs: true,
      curbColorHex: 0xfacc15,
    });
    addCoin(cur.x, cur.y + 1.9, cur.z);
    trackPoint(27);
  }

  // =========================================================================
  // STAGE 28: Schatten-Bögen (Dark Slate Curved Gallery with Arches & Lanterns)
  // =========================================================================
  advance(9.6, 0.25);
  placeCheckpoint(28, 0x1e293b);
  for (let i = 0; i < 5; i++) {
    turnDeg(i % 2 === 0 ? 22 : -14);
    advance(i === 0 ? 9.2 : 8.2, 0.35);
    placeHere('solid', 6.4, 1.5, 6.8, i % 2 === 0 ? 0x1e293b : 0x334155, {
      hasCurbs: true,
      curbColorHex: 0x38bdf8,
    });
    if (i === 1 || i === 3) addSkyArch(cur.x, cur.y, cur.z, curYaw, 7.4, 0x38bdf8);
    addCoin(cur.x, cur.y + 1.9, cur.z);
    trackPoint(28);
  }

  // =========================================================================
  // STAGE 29: Bröckel-Spirale (Curving Crumble Corkscrew!)
  // =========================================================================
  advance(9.2, 0.25);
  placeCheckpoint(29, 0x9f1239);
  for (let i = 0; i < 6; i++) {
    turnDeg(-22);
    advance(i === 0 ? 9.0 : 7.4, 0.65);
    placeHere('crumble', 5.0, 1.2, 5.0, 0xfb7185, { crumbleState: 'idle', crumbleTimer: 0 });
    addCoin(cur.x, cur.y + 1.8, cur.z);
    trackPoint(29);
  }

  // =========================================================================
  // STAGE 30: Laser-Schachbrett (Wide Checkerboard of Safe vs Kill-Bricks!)
  // =========================================================================
  advance(9.2, 0.3);
  placeCheckpoint(30, 0xbe123c);
  placeGuide(2.8);
  for (let row = 0; row < 4; row++) {
    advance(row === 0 ? 9.2 : 5.4, 0.1);
    for (let col = -1; col <= 1; col++) {
      const isKill = (row + col + 2) % 2 === 1;
      placeHere(
        isKill ? 'kill' : 'solid',
        4.8,
        1.25,
        4.8,
        isKill ? 0xff1e42 : 0x38bdf8,
        {},
        col * 5.0,
      );
      if (!isKill && (row + col) % 2 === 0) {
        const r = rightFromYaw(curYaw);
        addCoin(cur.x + r.x * col * 5.0, cur.y + 1.8, cur.z + r.z * col * 5.0);
      }
    }
    trackPoint(30);
  }

  // =========================================================================
  // STAGE 31: Sturm-Plattformen (Dynamic Moving X & Y Along a Curve!)
  // =========================================================================
  advance(9.0, 0.25);
  placeCheckpoint(31, 0x0f766e);
  for (let i = 0; i < 5; i++) {
    turnDeg(i % 2 === 0 ? -18 : 16);
    advance(i === 0 ? 9.4 : 8.6, 0.35);
    const r = rightFromYaw(curYaw);
    const vertical = i % 2 === 1;
    placeHere('moving', 5.2, 1.3, 5.2, vertical ? 0x14b8a6 : 0x06b6d4, {
      moveAxis: vertical ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(r.x, 0, r.z),
      moveAmp: vertical ? 2.1 : 4.2,
      moveSpeed: 1.5 + i * 0.12,
      movePhase: i * 1.1,
    });
    addCoin(cur.x, cur.y + 2.5, cur.z);
    trackPoint(31);
  }

  // =========================================================================
  // STAGE 32: Sonnen-S-Kurve (Golden S-Curve with Lanterns!)
  // =========================================================================
  advance(9.6, 0.25);
  placeCheckpoint(32, 0xd97706);
  [26, 26, 20, -44, -28, -22, 32].forEach((deg, i) => {
    turnDeg(deg);
    advance(i === 0 ? 9.0 : 7.8, 0.3);
    placeHere('solid', 5.6, 1.4, 6.2, i % 2 === 0 ? 0xf59e0b : 0xfacc15, {
      hasCurbs: true,
      curbColorHex: 0xffffff,
    });
    addCoin(cur.x, cur.y + 1.8, cur.z);
    trackPoint(32);
  });

  // =========================================================================
  // STAGE 33: Vulkan-Turm (Vertical Bounce Tower with Lava Rim!)
  // =========================================================================
  advance(9.5, 0.3);
  placeCheckpoint(33, 0xb91c1c);
  for (let i = 0; i < 3; i++) {
    turnDeg(-28);
    advance(i === 0 ? 8.8 : 8.2, 0.2);
    placeHere('bounce', 5.5, 1.2, 5.5, 0xf97316, { bounceVel: 25.5 });
    const f = forwardFromYaw(curYaw);
    addCoin(cur.x + f.x * 5.2, cur.y + 5.6, cur.z + f.z * 5.2);
    if (i < 2) {
      advance(14.5, 4.8);
      placeHere('solid', 8.6, 2.8, 8.6, 0x334155, { hasCurbs: true, curbColorHex: 0xef4444 });
      // Side forbidden lava strips
      placeHere('kill', 1.8, 1.2, 6.8, 0xff1e42, {}, -5.4, 0.1);
      placeHere('kill', 1.8, 1.2, 6.8, 0xff1e42, {}, 5.4, 0.1);
      trackPoint(33);
    }
  }
  advance(15.2, 4.8);

  // =========================================================================
  // STAGE 34: Kristall-Slalom (Narrow Twisting Translucent Ice!)
  // =========================================================================
  placeCheckpoint(34, 0x0284c7);
  placeGuide(2.8);
  [-30, -24, 48, 28, -42, -18, 26].forEach((deg, i) => {
    turnDeg(deg);
    advance(i === 0 ? 9.4 : 8.0, 0.2);
    placeHere('ice', 4.6, 1.2, 7.2, i % 2 === 0 ? 0x38bdf8 : 0x7dd3fc, {
      hasCurbs: true,
      curbColorHex: 0xffffff,
    });
    addCoin(cur.x, cur.y + 1.8, cur.z);
    trackPoint(34);
  });

  // =========================================================================
  // STAGE 35: Mega-Turbo-Ring (140° Boost Highway Orbiting a Sky Spire!)
  // =========================================================================
  advance(9.4, 0.25);
  placeCheckpoint(35, 0x4f46e5);
  {
    const r35 = rightFromYaw(curYaw);
    const f35 = forwardFromYaw(curYaw);
    addWatchtower(cur.x - r35.x * 16 + f35.x * 18, cur.y - 2, cur.z - r35.z * 16 + f35.z * 18, curYaw, 0xfacc15);
  }
  for (let i = 0; i < 7; i++) {
    turnDeg(20); // 140° dramatic high-speed boost ring!
    advance(i === 0 ? 9.6 : 9.0, 0.2);
    placeHere('boost', 6.8, 1.25, 9.4, i % 2 === 0 ? 0x0ea5e9 : 0x6366f1, {
      boostSpeed: 28,
      hasCurbs: true,
      curbColorHex: 0xe0f2fe,
    });
    addCoin(cur.x, cur.y + 1.9, cur.z);
    trackPoint(35);
  }

  // =========================================================================
  // STAGE 36: Königs-Walzen (Twin Giant High-Speed Golden Sweeper Arenas!)
  // =========================================================================
  advance(10.0, 0.25);
  placeCheckpoint(36, 0xca8a04);
  for (let i = 0; i < 2; i++) {
    if (i > 0) turnDeg(-36);
    advance(i === 0 ? 12.6 : 15.2, 0.2);
    placeHere('solid', 15.6, 1.8, 15.6, i === 0 ? 0xf59e0b : 0xd97706, {
      hasCurbs: true,
      curbColorHex: 0xfef08a,
    });
    addSweeper(cur.x, cur.y + 1.05, cur.z, 7.4, i === 0 ? 2.45 : -2.65, true);
    addCoin(cur.x, cur.y + 2.6, cur.z);
    trackPoint(36);
  }

  // =========================================================================
  // STAGE 37: Himmels-Sprünge (High Bounce Chain Over Sky Arches!)
  // =========================================================================
  advance(12.6, 0.3);
  placeCheckpoint(37, 0x0d9488);
  for (let i = 0; i < 3; i++) {
    if (i > 0) turnDeg(22);
    advance(i === 0 ? 8.8 : 8.4, 0.2);
    placeHere('bounce', 5.8, 1.25, 5.8, 0x2dd4bf, { bounceVel: 26.0 });
    const f = forwardFromYaw(curYaw);
    addCoin(cur.x + f.x * 5.2, cur.y + 5.8, cur.z + f.z * 5.2);
    addSkyArch(cur.x + f.x * 7.5, cur.y + 2.5, cur.z + f.z * 7.5, curYaw, 8.2, 0xfef08a);
    if (i < 2) {
      advance(15.0, 4.6);
      placeHere('solid', 8.0, 2.6, 8.0, 0x0f766e);
      trackPoint(37);
    }
  }
  advance(15.4, 4.6);

  // =========================================================================
  // STAGE 38: Omega-Bröckel (Rapid Curving Crumble Finale!)
  // =========================================================================
  placeCheckpoint(38, 0xe11d48);
  placeGuide(2.8);
  for (let i = 0; i < 6; i++) {
    turnDeg(i % 2 === 0 ? 18 : -12);
    advance(i === 0 ? 9.0 : 7.4, 0.3);
    placeHere('crumble', 4.8, 1.2, 4.8, 0xf43f5e, { crumbleState: 'idle', crumbleTimer: 0 });
    addCoin(cur.x, cur.y + 1.8, cur.z);
    trackPoint(38);
  }

  // =========================================================================
  // STAGE 39: Giganten-Spirale (MASSIVE 360° CLIMBING RAINBOW HELIX!)
  // =========================================================================
  advance(9.8, 0.35);
  placeCheckpoint(39, 0x6d28d9);
  addSkyArch(cur.x, cur.y, cur.z, curYaw, 8.8, 0xc084fc);
  placeGuide(3.0);
  const giantSpiralPalette = [
    0xf43f5e, 0xf97316, 0xf59e0b, 0xfacc15, 0x84cc16, 0x22c55e,
    0x10b981, 0x06b6d4, 0x0ea5e9, 0x3b82f6, 0x6366f1, 0xa855f7,
  ];
  for (let i = 0; i < 12; i++) {
    turnDeg(30); // FULL 360° epic climbing corkscrew!
    advance(i === 0 ? 9.6 : 7.9, 1.12);
    placeHere('solid', 5.8, 1.45, 6.4, giantSpiralPalette[i], {
      hasCurbs: true,
      curbColorHex: 0xffffff,
    });
    addCoin(cur.x, cur.y + 1.9, cur.z);
    trackPoint(39);
  }

  // =========================================================================
  // STAGE 40: Olymp-Zitadelle (COLOSSAL GRAND FINALE CITADEL!)
  // =========================================================================
  advance(15.2, 2.8);
  const vicX = cur.x;
  const vicY = cur.y;
  const vicZ = cur.z;
  const vicYaw = curYaw;
  trackPoint(40);
  checkpoints.set(40, { pos: new THREE.Vector3(vicX, vicY + 0.5, vicZ), yaw: vicYaw });

  const fVic = forwardFromYaw(vicYaw);
  const rVic = rightFromYaw(vicYaw);
  const crownX = vicX + fVic.x * 3.5;
  const crownZ = vicZ + fVic.z * 3.5;

  addPlatform('victory_island', 'solid', crownX, vicY, crownZ, 28.0, 4.2, 26.0, 0xfef08a, vicYaw);
  addPlatform('victory_step1', 'solid', crownX, vicY + 0.9, crownZ, 15.0, 0.9, 13.5, 0xf59e0b, vicYaw);
  addPlatform('victory_step2', 'finish', crownX, vicY + 1.8, crownZ, 7.6, 0.9, 7.6, 0xfacc15, vicYaw);

  // Grand Entrance Arch & 4 Corner Citadel Watchtowers!
  addSkyArch(vicX - fVic.x * 8.2, vicY, vicZ - fVic.z * 8.2, vicYaw, 10.6, 0xfacc15);
  for (const [lat, along, rc] of [
    [-11.2, -9.8, 0xf59e0b],
    [11.2, -9.8, 0xef4444],
    [-11.2, 9.8, 0x3b82f6],
    [11.2, 9.8, 0xa855f7],
  ] as const) {
    addWatchtower(crownX + rVic.x * lat + fVic.x * along, vicY, crownZ + rVic.z * lat + fVic.z * along, vicYaw, rc);
  }

  // 4 stately white marble temple colonnade pillars with golden caps around crown
  for (const [lat, along] of [
    [-7.4, -5.8],
    [7.4, -5.8],
    [-7.4, 5.8],
    [7.4, 5.8],
  ] as const) {
    const px = crownX + rVic.x * lat + fVic.x * along;
    const pz = crownZ + rVic.z * lat + fVic.z * along;
    addBldgBox(px, vicY + 0.5, pz, 2.0, 1.0, 2.0, 0xe2e8f0, vicYaw);
    addBldgBox(px, vicY + 4.9, pz, 1.35, 7.8, 1.35, 0xf8fafc, vicYaw);
    addBldgBox(px, vicY + 9.1, pz, 2.1, 0.8, 2.1, 0xfacc15, vicYaw, { neon: true });
    addLantern(px + (lat < 0 ? 2.0 : -2.0), vicY, pz, 0xfef08a);
  }
  // Rear temple entablature beam linking back pillars
  const backX = crownX - fVic.x * 5.8;
  const backZ = crownZ - fVic.z * 5.8;
  addBldgBox(backX, vicY + 9.9, backZ, 17.6, 1.2, 2.0, 0xf8fafc, vicYaw);
  addBldgBox(backX, vicY + 10.9, backZ, 12.6, 1.0, 2.2, 0xf59e0b, vicYaw);

  // Trees & 8 fluttering banners around Olymp-Zitadelle
  for (const [lat, along] of [
    [-11.0, -5.0],
    [11.0, -5.0],
    [-11.0, 5.0],
    [11.0, 5.0],
  ] as const) {
    addTree(
      crownX + rVic.x * lat + fVic.x * along,
      vicY,
      crownZ + rVic.z * lat + fVic.z * along,
      1.2,
    );
  }

  const poleMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.7, roughness: 0.25 }));
  const flagColors = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0xa855f7, 0xec4899, 0x06b6d4, 0xfacc15];
  const bannerCoords: [number, number][] = [
    [-11.5, 11.2],
    [11.5, 11.2],
    [-11.8, 3.8],
    [11.8, 3.8],
    [-11.8, -3.8],
    [11.8, -3.8],
    [-11.5, -11.2],
    [11.5, -11.2],
  ];
  bannerCoords.forEach(([lat, along], i) => {
    const fx = crownX + rVic.x * lat + fVic.x * along;
    const fz = crownZ + rVic.z * lat + fVic.z * along;
    bannerData.push({
      x: fx,
      y: vicY,
      z: fz,
      yaw: vicYaw,
      colorHex: flagColors[i],
      sideSign: lat < 0 ? 1 : -1,
    });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 13.0, 10), poleMat);
    pole.position.set(fx, vicY + 6.5, fz);
    pole.castShadow = true;
    group.add(pole);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 10), coinRimMat);
    ball.position.set(fx, vicY + 13.15, fz);
    group.add(ball);
    const fMat = registerMat(
      new THREE.MeshStandardMaterial({ color: flagColors[i], side: THREE.DoubleSide, roughness: 0.5 }),
    );
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.2, 6, 1), fMat);
    flag.position.set(fx + (lat < 0 ? 2.1 : -2.1), vicY + 11.6, fz);
    flag.rotation.y = vicYaw;
    group.add(flag);
    flags.push(flag);
  });

  // Giant spinning Golden Trophy Crown
  const crownBaseY = vicY + 4.4;
  const crownTrophy = new THREE.Group();
  crownTrophy.position.set(crownX, crownBaseY, crownZ);
  crownTrophy.add(new THREE.Mesh(new THREE.CylinderGeometry(2.2, 1.75, 1.0, 8), coinRimMat));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.65, 4), coinRimMat);
    spike.position.set(Math.cos(a) * 1.65, 1.15, Math.sin(a) * 1.65);
    crownTrophy.add(spike);
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      registerMat(
        new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? 0x38bdf8 : 0xf43f5e,
          emissive: i % 2 === 0 ? 0x0284c7 : 0xbe123c,
          emissiveIntensity: 0.65,
        }),
      ),
    );
    gem.position.set(Math.cos(a) * 2.0, 0.05, Math.sin(a) * 2.0);
    crownTrophy.add(gem);
  }
  const crownGlow = new THREE.Mesh(
    new THREE.TorusGeometry(3.1, 0.14, 10, 32),
    registerMat(new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.9 })),
  );
  crownGlow.rotation.x = Math.PI / 2;
  crownGlow.position.y = -1.6;
  crownTrophy.add(crownGlow);
  group.add(crownTrophy);

  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    addCoin(crownX + Math.cos(a) * 8.2, vicY + 2.5, crownZ + Math.sin(a) * 8.2);
  }

  // =========================================================================
  // Compute World Bounds & Surround the Entire Curved Path with Sky, Ocean, Islands & Clouds!
  // =========================================================================
  let minX = -30, maxX = 30, minZ = -30, maxZ = 30;
  for (const pt of minimapPoints) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.z < minZ) minZ = pt.z;
    if (pt.z > maxZ) maxZ = pt.z;
  }
  const centerX = (minX + maxX) / 2;
  const centerZ = (minZ + maxZ) / 2;
  const span = Math.max(maxX - minX, maxZ - minZ, 400);

  // Sunlit Gradient Sky Dome centered on the curved world
  const skyGeo = new THREE.SphereGeometry(Math.max(1250, span * 2.4), 32, 20);
  const skyMat = registerMat(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x1f6fd6) },
        midColor: { value: new THREE.Color(0x6ec1f7) },
        horizonColor: { value: new THREE.Color(0xfef0d5) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos - vec3(${centerX.toFixed(1)}, 0.0, ${centerZ.toFixed(1)})).y;
          vec3 col = mix(horizonColor, midColor, smoothstep(-0.08, 0.28, h));
          col = mix(col, topColor, smoothstep(0.24, 0.78, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.position.set(centerX, 0, centerZ);
  group.add(skyMesh);

  // Turquoise Ocean far below
  const oceanBump = registerTex(cloneRepeatedTexture(textures.oceanBumpMap, 75, 75));
  const oceanSize = Math.max(2600, span * 4.2);
  const oceanGeo = new THREE.PlaneGeometry(oceanSize, oceanSize, 1, 1);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.28,
      metalness: 0.12,
      bumpMap: oceanBump,
      bumpScale: 0.35,
    }),
  );
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.set(centerX, -28, centerZ);
  group.add(ocean);

  // Scenic Floating Islands scattered organically around the curved 40-stage route
  const grassTopMat = makeStudMat(0x4ade80, 12, 12, { roughness: 0.55 });
  const dirtMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.9 }));
  for (let i = 0; i < minimapPoints.length; i += 8) {
    const pt = minimapPoints[i];
    const side = i % 16 === 0 ? 1 : -1;
    const dist = 46 + (i % 3) * 18;
    const ix = pt.x + side * dist;
    const iz = pt.z + ((i % 5) - 2) * 12;
    const iy = Math.max(-8, Math.min(85, i * 0.44 - 4));
    const s = 1.45 + (i % 3) * 0.35;
    islandData.push({ x: ix, y: iy, z: iz, scale: s });
    const g = new THREE.Group();
    g.position.set(ix, iy, iz);
    g.scale.setScalar(s);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(14, 2.2, 14), grassTopMat));
    const rock = new THREE.Mesh(new THREE.ConeGeometry(8.5, 11, 6), dirtMat);
    rock.rotation.x = Math.PI;
    rock.position.y = -6.5;
    g.add(rock);
    group.add(g);
    addTree(ix - 2.4 * s, iy + 1.1 * s, iz + 1.4 * s, 0.9 * s);
    addTree(ix + 2.6 * s, iy + 1.1 * s, iz - 2.0 * s, 1.1 * s);
    if (i % 24 === 0) {
      addWatchtower(ix, iy + 1.1 * s, iz, 0, i % 48 === 0 ? 0xf59e0b : 0x0ea5e9);
    }
  }

  // Fluffy drifting clouds spanning the gigantic 40-stage bounding area
  const cloudMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 }));
  for (let i = 0; i < 68; i++) {
    const cg = new THREE.Group();
    const cx = minX - 90 + Math.random() * (maxX - minX + 180);
    const cz = minZ - 90 + Math.random() * (maxZ - minZ + 180);
    const cy = 14 + Math.random() * 115;
    const puffCount = 3 + (i % 3);
    const driftSpeed = 0.7 + Math.random() * 0.9;
    cloudData.push({ x: cx, y: cy, z: cz, puffs: puffCount, driftSpeed });
    cg.position.set(cx, cy, cz);
    for (let p = 0; p < puffCount; p++) {
      const puff = new THREE.Mesh(
        new THREE.BoxGeometry(9 + Math.random() * 8, 2.8 + Math.random() * 2.4, 7 + Math.random() * 6),
        cloudMat,
      );
      puff.position.set((p - 1.2) * 5.2, (p % 2) * 1.5, (Math.random() - 0.5) * 4);
      cg.add(puff);
    }
    cg.userData.driftSpeed = driftSpeed;
    cg.userData.wrapMin = minX - 120;
    cg.userData.wrapMax = maxX + 120;
    clouds.push(cg);
    group.add(cg);
  }

  return {
    group,
    platforms,
    sweepers,
    coins,
    guideArrows,
    checkpoints,
    minimapPoints,
    minimapBounds: { minX, maxX, minZ, maxZ },
    clouds,
    flags,
    crownTrophy,
    ocean,
    skyMesh,
    lavaMaterials,
    boostMaterials,
    spawnPos,
    spawnYaw: 0,
    finishPos: new THREE.Vector3(crownX, vicY + 1.6, crownZ),
    crownBaseY,
    totalPathLength,
    treeData,
    archData,
    islandData,
    bannerData,
    cloudData,
    buildingParts,
    dispose: () => {
      group.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          (child as THREE.Mesh).geometry.dispose();
        }
      });
      extraTextures.forEach((t) => t.dispose());
      extraMaterials.forEach((m) => m.dispose());
    },
  };
}
