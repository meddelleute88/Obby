import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameAudio } from './audio';
import { AvatarRig, createAvatar } from './avatar';
import { BuiltCourse, buildObbyCourse, PlatformEntity } from './course';
import { createTextureLibrary, ProceduralTextureLibrary } from './textures';
import { GamePhase, HudSnapshot, loadSavedStats, saveStats, SkinId, SKINS, STAGES } from './types';

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  scale0: number;
}

// Pre-allocated scratch vectors (zero GC in hot loop)
const _moveDir = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _curLook = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();

const PLAYER_HALF_W = 0.44;
const PLAYER_HEIGHT = 2.35;
const GRAVITY = 34;
const MOVE_SPEED = 12.6;
const JUMP_VEL = 14.8;
const DOUBLE_JUMP_VEL = 13.8;
const DASH_SPEED = 27.5;
const DASH_DURATION = 0.19;
const DASH_COOLDOWN = 1.35;
const COYOTE_TIME = 0.14;
const JUMP_BUFFER_TIME = 0.14;
const FALL_DROP_BELOW_CP = 18;

const ZOOM_DISTANCES: Record<'near' | 'normal' | 'far', number> = {
  near: 8.5,
  normal: 12.5,
  far: 18.0,
};

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class ObbyEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private textures: ProceduralTextureLibrary;
  private course: BuiltCourse;
  private avatar: AvatarRig;
  private audio = new GameAudio();
  private isSoftwareGl: boolean;
  private pmremRT: THREE.WebGLRenderTarget;

  // Particle pool
  private particles: Particle[] = [];
  private particleGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);

  // Game state
  private phase: GamePhase = 'title';
  private skin: SkinId;
  private stage = 1;
  private highestStage = 1;
  private coinsCollected = 0;
  private elapsedTime = 0;
  private deaths = 0;
  private bestTime: number | null;
  private totalCoinsEver: number;
  private isNewBest = false;
  private toast: HudSnapshot['toast'] = null;
  private toastTimer = 0;
  private toastIdSeq = 1;
  private flash: HudSnapshot['flash'] = null;
  private flashTimer = 0;
  private flashIdSeq = 1;

  // Physics state
  private playerPos = new THREE.Vector3();
  private playerVel = new THREE.Vector3();
  private playerYaw = 0; // 0 = facing -Z
  private grounded = false;
  private standingPlatform: PlatformEntity | null = null;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private jumpsLeft = 2;
  private dashTimer = 0;
  private dashCooldown = 0;
  private dashDir = new THREE.Vector3(0, 0, -1);
  private boostTimer = 0;
  private flipAngle = 0;
  private flipSpinning = false;
  private squash = 0;
  private squashVel = 0;
  private respawnInvuln = 0;
  private fireworkTimer = 0;

  // Camera orbit state
  private camYaw = 0; // 0 = camera sits behind player on +Z looking toward -Z
  private camPitch = 0.34;
  private camZoom: 'near' | 'normal' | 'far' = 'normal';
  private camDist = ZOOM_DISTANCES.normal;
  private camShake = 0;
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Input state
  private keys = new Set<string>();
  private virtualMove = { x: 0, y: 0 };

  // Loop & lifecycle
  private frameId = 0;
  private running = true;
  private lastTime = 0;
  private worldTime = 0;
  private lastHudPush = 0;
  private disposed = false;

  // Bound event listeners
  private boundResize: () => void;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerUp: () => void;
  private boundWheel: (e: WheelEvent) => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    const saved = loadSavedStats();
    this.bestTime = saved.bestTime;
    this.totalCoinsEver = saved.totalCoinsEver;
    this.skin = saved.selectedSkin;

    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.cursor = 'grab';
    container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x93cdf5);
    this.scene.fog = new THREE.Fog(0xdbeafe, 130, 560);

    // Studio environment map (critical for golden coins, trophy crown & glossy studs)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmremRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.pmremRT.texture;
    pmrem.dispose();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(58, Math.max(0.1, width / Math.max(1, height)), 0.1, 2400);

    // Warm/cool 3-point sunlit lighting rig
    const hemi = new THREE.HemisphereLight(0xbde4ff, 0x7c6f5b, 0.92);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.55);
    this.sunLight.position.set(28, 52, 22);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 150;
    const d = 34;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rim = new THREE.DirectionalLight(0x93c5fd, 0.52);
    rim.position.set(-22, 18, -45);
    this.scene.add(rim);

    // Procedural textures, course & avatar
    this.textures = createTextureLibrary(this.renderer.capabilities.getMaxAnisotropy());
    this.course = buildObbyCourse(this.textures);
    this.scene.add(this.course.group);

    this.avatar = createAvatar(this.textures, this.skin);
    this.scene.add(this.avatar.root);

    this.resetPlayerTo(this.course.spawnPos, this.course.spawnYaw);
    _curLook.copy(this.playerPos).add(new THREE.Vector3(0, 1.8, 0));
    this.camera.position.set(7, 6.2, 14);
    this.camera.lookAt(_curLook);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind listeners
    this.boundResize = this.handleResize.bind(this);
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundPointerDown = this.handlePointerDown.bind(this);
    this.boundPointerMove = this.handlePointerMove.bind(this);
    this.boundPointerUp = this.handlePointerUp.bind(this);
    this.boundWheel = this.handleWheel.bind(this);
    this.boundContextLost = (e) => {
      e.preventDefault();
      this.running = false;
    };
    this.boundContextRestored = () => {
      this.running = true;
      this.lastTime = performance.now();
      this.scheduleNextFrame();
    };

    window.addEventListener('resize', this.boundResize);
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    canvas.addEventListener('pointerdown', this.boundPointerDown);
    window.addEventListener('pointermove', this.boundPointerMove);
    window.addEventListener('pointerup', this.boundPointerUp);
    canvas.addEventListener('wheel', this.boundWheel, { passive: true });
    canvas.addEventListener('webglcontextlost', this.boundContextLost);
    canvas.addEventListener('webglcontextrestored', this.boundContextRestored);

    this.pushHud(true);
    this.lastTime = performance.now();
    this.tick();
  }

  private scheduleNextFrame(): void {
    if (this.disposed || !this.running) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (this.disposed || !this.running) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (sync && status === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(() => this.tick(), 65);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed || !this.running) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.worldTime += dt;

    this.updateCourseWorld(dt);
    this.updateParticles(dt);

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toast = null;
        this.pushHud(true);
      }
    }
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) {
        this.flash = null;
      }
    }

    if (this.phase === 'playing') {
      this.elapsedTime += dt;
      this.updatePlayerPhysics(dt);
      this.updateCoins(dt);
      this.updateChaseCamera(dt);
    } else if (this.phase === 'victory') {
      this.fireworkTimer -= dt;
      if (this.fireworkTimer <= 0) {
        this.fireworkTimer = 0.7 + Math.random() * 0.45;
        this.spawnFireworkBurst();
      }
      this.updateVictoryCamera(dt);
      this.avatar.updateAnimation({
        dt,
        time: this.worldTime,
        speed: 0,
        grounded: true,
        verticalVel: 0,
        dashing: false,
        flipAngle: 0,
        squash: 0,
        victory: true,
      });
    } else {
      // Title or Paused live orbiting showcase
      this.updateShowcaseCamera(dt);
      this.avatar.updateAnimation({
        dt,
        time: this.worldTime,
        speed: 0,
        grounded: true,
        verticalVel: 0,
        dashing: false,
        flipAngle: 0,
        squash: 0,
        victory: false,
      });
    }

    // Keep shadow map tightly anchored around the player
    this.sunLight.position.set(this.playerPos.x + 28, this.playerPos.y + 46, this.playerPos.z + 24);
    this.sunLight.target.position.copy(this.playerPos);
    this.sunLight.target.updateMatrixWorld();

    this.renderer.render(this.scene, this.camera);

    if (now - this.lastHudPush > 90) {
      this.pushHud(false);
    }

    this.scheduleNextFrame();
  }

  private updateCourseWorld(dt: number): void {
    const t = this.worldTime;

    // Drift sky clouds gently across full curved world bounds
    for (const cloud of this.course.clouds) {
      const speed = (cloud.userData.driftSpeed as number) || 0.8;
      const wMin = (cloud.userData.wrapMin as number) ?? -180;
      const wMax = (cloud.userData.wrapMax as number) ?? 180;
      cloud.position.x += speed * dt;
      if (cloud.position.x > wMax) cloud.position.x = wMin;
    }

    // Bobbing golden curve guide arrows
    for (const ga of this.course.guideArrows) {
      ga.mesh.position.y = ga.baseY + Math.sin(t * 2.8 + ga.phase) * 0.25;
    }

    // Animate ocean bump scroll
    const oceanMat = this.course.ocean.material as THREE.MeshStandardMaterial;
    if (oceanMat.bumpMap) {
      oceanMat.bumpMap.offset.x = (t * 0.015) % 1;
      oceanMat.bumpMap.offset.y = (t * 0.008) % 1;
    }

    // Animate lava & boost chevron UV scrolling
    for (const lm of this.course.lavaMaterials) {
      if (lm.map) {
        lm.map.offset.x = (t * 0.08) % 1;
        lm.map.offset.y = Math.sin(t * 0.5) * 0.06;
      }
      lm.emissiveIntensity = 0.92 + Math.sin(t * 3.5) * 0.16;
    }
    for (const bm of this.course.boostMaterials) {
      if (bm.map) {
        bm.map.offset.y = -(t * 1.45) % 1;
      }
    }

    // Move platforms & handle crumbling timers
    for (const p of this.course.platforms) {
      p.prevPos.copy(p.pos);

      if (p.kind === 'moving' && p.moveAxis && p.moveAmp && p.moveSpeed) {
        const offset = Math.sin(t * p.moveSpeed + (p.movePhase || 0)) * p.moveAmp;
        p.pos.set(
          p.basePos.x + p.moveAxis.x * offset,
          p.basePos.y + p.moveAxis.y * offset,
          p.basePos.z + p.moveAxis.z * offset,
        );
        p.mesh.position.copy(p.pos);
      } else if (p.kind === 'crumble') {
        if (p.crumbleState === 'shaking') {
          p.crumbleTimer = (p.crumbleTimer || 0) - dt;
          const mag = 0.12;
          p.mesh.position.set(
            p.basePos.x + (Math.random() - 0.5) * mag * 2,
            p.basePos.y + (Math.random() - 0.5) * mag,
            p.basePos.z + (Math.random() - 0.5) * mag * 2,
          );
          if (p.mainMat) {
            p.mainMat.color.setHex(Math.sin(t * 38) > 0 ? 0xfda4af : 0xef4444);
          }
          if ((p.crumbleTimer || 0) <= 0) {
            p.crumbleState = 'gone';
            p.crumbleTimer = 2.7;
            p.mesh.visible = false;
            this.spawnBurst(p.pos, 0xfb7185, 14, 7);
          }
        } else if (p.crumbleState === 'gone') {
          p.crumbleTimer = (p.crumbleTimer || 0) - dt;
          if ((p.crumbleTimer || 0) <= 0) {
            p.crumbleState = 'idle';
            p.mesh.visible = true;
            p.mesh.position.copy(p.basePos);
            p.pos.copy(p.basePos);
            if (p.mainMat) p.mainMat.color.setHex(0xffffff);
          }
        }
      } else if (p.kind === 'checkpoint' && p.beaconCrystal) {
        p.beaconCrystal.rotation.y = t * (p.activated ? 2.4 : 1.1);
        p.beaconCrystal.position.y = p.basePos.y + 5.7 + Math.sin(t * 2.5 + (p.stageIndex || 0)) * 0.25;
      }
    }

    // Rotate hazard sweepers
    for (const sw of this.course.sweepers) {
      sw.angle += sw.speed * dt;
      sw.pivot.rotation.y = sw.angle;
    }

    // Spin victory crown
    this.course.crownTrophy.rotation.y = t * 1.4;
    this.course.crownTrophy.position.y = this.course.crownBaseY + Math.sin(t * 2.4) * 0.35;

    // Gentle fluttering banners
    this.course.flags.forEach((flag, idx) => {
      flag.rotation.y = Math.sin(t * 2.8 + idx) * 0.14;
    });
  }

  private updatePlayerPhysics(dt: number): void {
    if (this.respawnInvuln > 0) this.respawnInvuln -= dt;
    if (this.boostTimer > 0) this.boostTimer -= dt;
    if (this.dashCooldown > 0) this.dashCooldown -= dt;
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer -= dt;

    // Gentle camera yaw keys Q/E
    if (this.keys.has('KeyQ')) this.camYaw += 2.0 * dt;
    if (this.keys.has('KeyE')) this.camYaw -= 2.0 * dt;

    // Carry player with moving platform
    if (this.grounded && this.standingPlatform && this.standingPlatform.kind === 'moving') {
      const dx = this.standingPlatform.pos.x - this.standingPlatform.prevPos.x;
      const dy = this.standingPlatform.pos.y - this.standingPlatform.prevPos.y;
      const dz = this.standingPlatform.pos.z - this.standingPlatform.prevPos.z;
      this.playerPos.x += dx;
      this.playerPos.y += dy;
      this.playerPos.z += dz;
    }

    // Movement input relative to camera yaw
    let inX = this.virtualMove.x;
    let inZ = this.virtualMove.y;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inZ += 1;

    _forward.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    _right.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
    _moveDir.set(0, 0, 0);
    _moveDir.addScaledVector(_forward, -inZ);
    _moveDir.addScaledVector(_right, inX);
    if (_moveDir.lengthSq() > 1) _moveDir.normalize();

    const maxSpeed = this.boostTimer > 0 ? 22.5 : MOVE_SPEED;

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.playerVel.x = this.dashDir.x * DASH_SPEED;
      this.playerVel.z = this.dashDir.z * DASH_SPEED;
      this.playerVel.y = Math.max(this.playerVel.y, 0.2);
      if (Math.random() < 0.7) {
        const skin = SKINS.find((s) => s.id === this.skin) || SKINS[0];
        this.spawnParticle(
          new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.1, this.playerPos.z),
          new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2),
          skin.trail,
          0.32,
          0,
          0.75,
        );
      }
    } else {
      const onIce = this.grounded && this.standingPlatform?.kind === 'ice';
      const accel = this.grounded ? (onIce ? 3.2 : 15) : 8.5;
      const targetVx = _moveDir.x * maxSpeed;
      const targetVz = _moveDir.z * maxSpeed;
      this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, targetVx, accel, dt);
      this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, targetVz, accel, dt);
    }

    // Rotate avatar toward movement direction smoothly
    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (_moveDir.lengthSq() > 0.04) {
      const targetYaw = Math.atan2(-_moveDir.x, -_moveDir.z);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * 14);
    }

    // Coyote timer
    if (this.grounded) {
      this.coyoteTimer = COYOTE_TIME;
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer -= dt;
    }

    // Buffered Jump / Double Jump
    if (this.jumpBufferTimer > 0) {
      if (this.coyoteTimer > 0) {
        this.executeJump(false);
      } else if (this.jumpsLeft > 0) {
        this.executeJump(true);
      }
    }

    // Gravity
    this.playerVel.y -= GRAVITY * dt;
    if (this.playerVel.y < -42) this.playerVel.y = -42;

    // Integrate X, Z then Y with crisp platform AABB resolution
    const prevY = this.playerPos.y;
    this.playerPos.x += this.playerVel.x * dt;
    this.playerPos.z += this.playerVel.z * dt;
    this.playerPos.y += this.playerVel.y * dt;

    let nowGrounded = false;
    let landedPlatform: PlatformEntity | null = null;
    let shadowY = -999;

    for (const p of this.course.platforms) {
      if (p.kind === 'crumble' && p.crumbleState === 'gone') continue;

      // Transform player XZ offset into platform's local rotated frame (supports all curves!)
      const dx = this.playerPos.x - p.pos.x;
      const dz = this.playerPos.z - p.pos.z;
      const cosY = p.yaw === 0 ? 1 : Math.cos(p.yaw);
      const sinY = p.yaw === 0 ? 0 : Math.sin(p.yaw);
      const localX = dx * cosY - dz * sinY;
      const localZ = dx * sinY + dz * cosY;

      if (p.kind === 'checkpoint') {
        const dy = Math.abs(this.playerPos.y - p.pos.y);
        if (Math.abs(localX) < p.half.x && Math.abs(localZ) < p.half.z && dy < 3.4) {
          this.activateCheckpoint(p);
        }
        continue;
      }

      const overlapX = Math.abs(localX) < p.half.x + PLAYER_HALF_W;
      const overlapZ = Math.abs(localZ) < p.half.z + PLAYER_HALF_W;

      if (overlapX && overlapZ) {
        const platTop = p.pos.y + p.half.y;
        const platBot = p.pos.y - p.half.y;

        if (platTop <= this.playerPos.y + 0.3 && platTop > shadowY) {
          shadowY = platTop;
        }

        // Landing on top surface
        if (this.playerVel.y <= 0 && prevY >= platTop - 0.55 && this.playerPos.y <= platTop + 0.08) {
          if (p.kind === 'lava' || p.kind === 'kill') {
            this.handleHazardHit(p.kind === 'kill' ? 'Verbotene Platte berührt!' : 'Lava berührt!');
            return;
          }

          if (p.kind === 'finish') {
            this.playerPos.y = platTop;
            this.triggerVictory();
            return;
          }

          if (p.kind === 'bounce') {
            this.playerPos.y = platTop;
            this.playerVel.y = p.bounceVel || 22;
            this.grounded = false;
            this.jumpsLeft = 1;
            this.squash = 0.28;
            this.flipSpinning = true;
            this.flipAngle = 0;
            this.audio.playBounce();
            this.spawnBurst(new THREE.Vector3(this.playerPos.x, platTop + 0.2, this.playerPos.z), 0xa3e635, 14, 7.5);
            continue;
          }

          if (p.kind === 'boost' && p.boostDir) {
            const freshBoost = this.boostTimer <= 0.12;
            this.boostTimer = 0.65;
            this.playerVel.x = p.boostDir.x * (p.boostSpeed || 26);
            this.playerVel.z = p.boostDir.z * (p.boostSpeed || 26);
            if (freshBoost) this.audio.playBoost();
          }

          if (p.kind === 'crumble' && p.crumbleState === 'idle') {
            p.crumbleState = 'shaking';
            p.crumbleTimer = 0.78;
            this.audio.playCrumble();
          }

          if (!this.grounded && this.playerVel.y < -6) {
            const fallIntensity = Math.min(1, Math.abs(this.playerVel.y) / 26);
            this.squash = -0.26 * fallIntensity;
            this.audio.playLand(fallIntensity);
            this.spawnBurst(new THREE.Vector3(this.playerPos.x, platTop + 0.08, this.playerPos.z), 0xffffff, 5, 3);
          }

          this.playerPos.y = platTop;
          this.playerVel.y = 0;
          nowGrounded = true;
          landedPlatform = p;
          continue;
        }

        // Side collision in rotated local space
        const overlapY = this.playerPos.y + PLAYER_HEIGHT > platBot && this.playerPos.y < platTop - 0.35;
        if (overlapY) {
          if (p.kind === 'lava' || p.kind === 'kill') {
            this.handleHazardHit(p.kind === 'kill' ? 'Verbotene Platte berührt!' : 'Lava berührt!');
            return;
          }
          const penLeft = localX + PLAYER_HALF_W + p.half.x;
          const penRight = p.half.x - (localX - PLAYER_HALF_W);
          const penFront = localZ + PLAYER_HALF_W + p.half.z;
          const penBack = p.half.z - (localZ - PLAYER_HALF_W);
          const minPen = Math.min(penLeft, penRight, penFront, penBack);
          if (minPen < 0.8) {
            let pushLX = 0;
            let pushLZ = 0;
            if (minPen === penLeft) pushLX = -penLeft;
            else if (minPen === penRight) pushLX = penRight;
            else if (minPen === penFront) pushLZ = -penFront;
            else pushLZ = penBack;
            // Transform push back into world space
            this.playerPos.x += pushLX * cosY + pushLZ * sinY;
            this.playerPos.z += -pushLX * sinY + pushLZ * cosY;
          }
        }
      }
    }

    this.grounded = nowGrounded;
    this.standingPlatform = landedPlatform;
    if (nowGrounded) {
      this.jumpsLeft = 2;
      this.flipSpinning = false;
      this.flipAngle = 0;
    }

    // Sweeper hazard bar collision (exact rotated line-segment distance in XZ)
    if (this.respawnInvuln <= 0) {
      for (const sw of this.course.sweepers) {
        const yMin = sw.height - sw.barThickness;
        const yMax = sw.height + sw.barThickness;
        if (this.playerPos.y + PLAYER_HEIGHT * 0.65 > yMin && this.playerPos.y < yMax) {
          const cosA = Math.cos(sw.angle);
          const sinA = Math.sin(sw.angle);
          // Transform player offset into sweeper local frame
          const rx = this.playerPos.x - sw.center.x;
          const rz = this.playerPos.z - sw.center.z;
          // Local X lies along bar; local Z is perpendicular distance
          const localX = rx * cosA - rz * sinA;
          const localZ = rx * sinA + rz * cosA;
          const minX = sw.doubleBar ? -sw.radius : 0;
          const maxX = sw.radius;
          if (localX >= minX - PLAYER_HALF_W && localX <= maxX + PLAYER_HALF_W && Math.abs(localZ) < sw.barThickness + PLAYER_HALF_W) {
            this.handleHazardHit('Von der Walze erwischt!');
            return;
          }
        }
      }
    }

    // Dynamic fall check relative to current checkpoint height (instant respawn!)
    const activeCp = this.course.checkpoints.get(this.stage);
    const fallThreshold = (activeCp ? activeCp.pos.y : 0) - FALL_DROP_BELOW_CP;
    if (this.playerPos.y < fallThreshold) {
      this.handleHazardHit('Runtergefallen! Zurück zum Checkpoint!');
      return;
    }

    // Spring-damper squash & stretch recovery
    this.squashVel += -this.squash * 120 * dt;
    this.squashVel *= Math.exp(-12 * dt);
    this.squash += this.squashVel * dt;

    if (this.flipSpinning) {
      this.flipAngle -= dt * 13.5;
      if (this.flipAngle <= -Math.PI * 2) {
        this.flipAngle = 0;
        this.flipSpinning = false;
      }
    }

    // Apply transform & contact shadow
    this.avatar.root.position.copy(this.playerPos);
    this.avatar.root.rotation.y = this.playerYaw;

    if (shadowY > -500) {
      const distAbove = Math.max(0, this.playerPos.y - shadowY);
      this.avatar.shadowDisc.visible = true;
      this.avatar.shadowDisc.position.y = shadowY - this.playerPos.y + 0.04;
      const sc = THREE.MathUtils.clamp(1.0 - distAbove * 0.055, 0.35, 1.0);
      this.avatar.shadowDisc.scale.setScalar(sc);
      (this.avatar.shadowDisc.material as THREE.MeshBasicMaterial).opacity = sc * 0.58;
    } else {
      this.avatar.shadowDisc.visible = false;
    }

    this.avatar.updateAnimation({
      dt,
      time: this.worldTime,
      speed: horizSpeed,
      grounded: this.grounded,
      verticalVel: this.playerVel.y,
      dashing: this.dashTimer > 0,
      flipAngle: this.flipAngle,
      squash: this.squash,
      victory: false,
    });
  }

  private executeJump(isDouble: boolean): void {
    this.jumpBufferTimer = 0;
    this.coyoteTimer = 0;
    this.grounded = false;
    this.standingPlatform = null;
    this.playerVel.y = isDouble ? DOUBLE_JUMP_VEL : JUMP_VEL;
    this.jumpsLeft = isDouble ? 0 : 1;
    this.squash = isDouble ? 0.24 : 0.18;
    this.audio.playJump(isDouble);

    if (isDouble) {
      this.flipSpinning = true;
      this.flipAngle = 0;
      const skin = SKINS.find((s) => s.id === this.skin) || SKINS[0];
      this.spawnBurst(new THREE.Vector3(this.playerPos.x, this.playerPos.y + 0.3, this.playerPos.z), skin.trail, 10, 5.2);
    } else {
      this.spawnBurst(new THREE.Vector3(this.playerPos.x, this.playerPos.y + 0.08, this.playerPos.z), 0xe2e8f0, 5, 2.8);
    }
  }

  private activateCheckpoint(p: PlatformEntity): void {
    if (!p.stageIndex || p.activated) return;
    p.activated = true;
    this.stage = Math.max(this.stage, p.stageIndex);
    this.highestStage = Math.max(this.highestStage, p.stageIndex);
    if (p.beaconMat) {
      p.beaconMat.color.setHex(0x10b981);
      p.beaconMat.emissive.setHex(0x059669);
      p.beaconMat.emissiveIntensity = 1.05;
    }
    this.audio.playCheckpoint();
    const st = STAGES.find((s) => s.index === p.stageIndex);
    this.showToast(`Checkpoint ${p.stageIndex}: ${st?.name || ''}`, 'success');
    this.triggerFlash('green');
    this.spawnBurst(new THREE.Vector3(p.pos.x, p.pos.y + 2.2, p.pos.z), 0x34d399, 18, 8.5);
    this.pushHud(true);
  }

  private handleHazardHit(reason: string): void {
    this.deaths += 1;
    this.audio.playOof();
    this.camShake = 0.55;
    this.triggerFlash('red');
    this.showToast(reason, 'warn');
    this.spawnBurst(new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.1, this.playerPos.z), 0xef4444, 18, 9);
    this.respawnAtCheckpoint(false);
    this.pushHud(true);
  }

  private triggerVictory(): void {
    this.phase = 'victory';
    this.isNewBest = false;
    if (this.bestTime === null || this.elapsedTime < this.bestTime) {
      this.bestTime = this.elapsedTime;
      this.isNewBest = true;
    }
    this.totalCoinsEver += this.coinsCollected;
    saveStats({
      bestTime: this.bestTime,
      totalCoinsEver: this.totalCoinsEver,
      selectedSkin: this.skin,
    });
    this.audio.playVictory();
    this.triggerFlash('gold');
    this.fireworkTimer = 0.15;
    this.playerPos.copy(this.course.finishPos);
    this.playerPos.y += 0.2;
    this.avatar.root.position.copy(this.playerPos);
    this.avatar.root.rotation.y = Math.PI;
    this.spawnFireworkBurst();
    this.spawnFireworkBurst();
    this.pushHud(true);
  }

  private updateCoins(dt: number): void {
    const t = this.worldTime;
    const pCenterY = this.playerPos.y + 1.15;
    for (const c of this.course.coins) {
      if (c.collected) continue;
      c.mesh.rotation.y = t * 2.8 + c.phase;
      c.mesh.position.y = c.basePos.y + Math.sin(t * 3.1 + c.phase) * 0.22;

      const dx = this.playerPos.x - c.mesh.position.x;
      const dy = pCenterY - c.mesh.position.y;
      const dz = this.playerPos.z - c.mesh.position.z;
      const distSq = dx * dx + dy * dy + dz * dz;

      // Subtle coin magnet
      if (distSq < 11.5) {
        c.mesh.position.x += dx * Math.min(1, dt * 11);
        c.mesh.position.y += dy * Math.min(1, dt * 11);
        c.mesh.position.z += dz * Math.min(1, dt * 11);
      }
      if (distSq < 2.2) {
        c.collected = true;
        c.mesh.visible = false;
        this.coinsCollected += 1;
        this.audio.playCoin();
        this.spawnBurst(c.mesh.position, 0xfacc15, 8, 5.2);
        this.pushHud(true);
      }
    }
  }

  private updateChaseCamera(dt: number): void {
    const desiredDist = ZOOM_DISTANCES[this.camZoom];
    this.camDist = THREE.MathUtils.damp(this.camDist, desiredDist, 8, dt);

    // Dynamic FOV punch while dashing or boosted
    const targetFov = this.dashTimer > 0 ? 70 : this.boostTimer > 0 ? 66 : 58;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 10, dt);
      this.camera.updateProjectionMatrix();
    }

    const cosP = Math.cos(this.camPitch);
    const sinP = Math.sin(this.camPitch);
    _targetCamPos.set(
      this.playerPos.x + Math.sin(this.camYaw) * cosP * this.camDist,
      this.playerPos.y + 2.4 + sinP * this.camDist,
      this.playerPos.z + Math.cos(this.camYaw) * cosP * this.camDist,
    );

    // Prevent camera from diving below ocean
    if (_targetCamPos.y < -12) _targetCamPos.y = -12;

    this.camera.position.lerp(_targetCamPos, 1 - Math.exp(-10 * dt));

    if (this.camShake > 0) {
      this.camShake = Math.max(0, this.camShake - dt * 2.2);
      this.camera.position.x += (Math.random() - 0.5) * this.camShake;
      this.camera.position.y += (Math.random() - 0.5) * this.camShake * 0.7;
    }

    _targetLook.set(this.playerPos.x, this.playerPos.y + 1.9, this.playerPos.z);
    _curLook.lerp(_targetLook, 1 - Math.exp(-12 * dt));
    this.camera.lookAt(_curLook);
  }

  private updateShowcaseCamera(dt: number): void {
    const t = this.worldTime * 0.24;
    const radius = 14.5;
    _targetCamPos.set(
      this.playerPos.x + Math.sin(t) * radius,
      this.playerPos.y + 5.6 + Math.sin(t * 1.3) * 0.6,
      this.playerPos.z + Math.cos(t) * radius * 0.85,
    );
    this.camera.position.lerp(_targetCamPos, 1 - Math.exp(-4 * dt));
    _targetLook.set(this.playerPos.x, this.playerPos.y + 1.8, this.playerPos.z - 5);
    _curLook.lerp(_targetLook, 1 - Math.exp(-4 * dt));
    this.camera.lookAt(_curLook);
  }

  private updateVictoryCamera(dt: number): void {
    const t = this.worldTime * 0.55;
    _targetCamPos.set(
      this.course.finishPos.x + Math.sin(t) * 11,
      this.course.finishPos.y + 5.2,
      this.course.finishPos.z + Math.cos(t) * 11,
    );
    this.camera.position.lerp(_targetCamPos, 1 - Math.exp(-4 * dt));
    _targetLook.set(this.course.finishPos.x, this.course.finishPos.y + 2.0, this.course.finishPos.z);
    _curLook.lerp(_targetLook, 1 - Math.exp(-5 * dt));
    this.camera.lookAt(_curLook);
  }

  private spawnParticle(
    origin: THREE.Vector3,
    vel: THREE.Vector3,
    color: number,
    maxLife = 0.5,
    gravity = 16,
    scale0 = 1,
  ): void {
    if (this.particles.length > 140) return;
    const mat = new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(this.particleGeo, mat);
    mesh.position.copy(origin);
    mesh.scale.setScalar(scale0);
    this.scene.add(mesh);
    this.particles.push({ mesh, vel, life: maxLife, maxLife, gravity, scale0 });
  }

  private spawnBurst(origin: THREE.Vector3, color: number, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.75) * speed;
      const vel = new THREE.Vector3(Math.cos(theta) * spd, (0.4 + Math.random() * 0.9) * speed * 0.85, Math.sin(theta) * spd);
      this.spawnParticle(origin, vel, color, 0.42 + Math.random() * 0.25, 22, 0.7 + Math.random() * 0.6);
    }
  }

  private spawnFireworkBurst(): void {
    const palette = [0xfacc15, 0x38bdf8, 0xf43f5e, 0x34d399, 0xa855f7, 0xfb923c];
    const col = palette[Math.floor(Math.random() * palette.length)];
    _tmpVec.set(
      this.course.finishPos.x + (Math.random() - 0.5) * 18,
      this.course.finishPos.y + 7 + Math.random() * 7,
      this.course.finishPos.z + (Math.random() - 0.5) * 14,
    );
    this.spawnBurst(_tmpVec, col, 20, 10.5);
    this.audio.playFirework();
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 6;
      p.mesh.rotation.y += dt * 5;
      const ratio = p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.01, p.scale0 * ratio));
    }
  }

  private resetPlayerTo(pos: THREE.Vector3, yaw = 0): void {
    this.playerPos.copy(pos);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = yaw;
    this.camYaw = yaw;
    this.grounded = false;
    this.standingPlatform = null;
    this.jumpsLeft = 2;
    this.dashTimer = 0;
    this.boostTimer = 0;
    this.flipSpinning = false;
    this.flipAngle = 0;
    this.respawnInvuln = 0.65;
    this.avatar.root.position.copy(this.playerPos);
    this.avatar.root.rotation.y = this.playerYaw;
  }

  private showToast(text: string, tone: 'success' | 'warn' | 'info' = 'info'): void {
    this.toast = { id: this.toastIdSeq++, text, tone };
    this.toastTimer = 2.1;
  }

  private triggerFlash(color: 'red' | 'green' | 'gold'): void {
    this.flash = { id: this.flashIdSeq++, color };
    this.flashTimer = 0.35;
  }

  private pushHud(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 80) return;
    this.lastHudPush = now;
    const st = STAGES.find((s) => s.index === this.stage) || STAGES[0];
    const progressRatio = THREE.MathUtils.clamp((this.stage - 1) / Math.max(1, STAGES.length - 1), 0, 1);
    this.onHudUpdate({
      phase: this.phase,
      stage: this.stage,
      totalStages: STAGES.length,
      stageName: st.name,
      highestStage: this.highestStage,
      coins: this.coinsCollected,
      totalCoins: this.course.coins.length,
      elapsedTime: this.elapsedTime,
      deaths: this.deaths,
      bestTime: this.bestTime,
      isNewBest: this.isNewBest,
      dashReadyRatio: THREE.MathUtils.clamp(1 - this.dashCooldown / DASH_COOLDOWN, 0, 1),
      jumpsLeft: this.jumpsLeft,
      skin: this.skin,
      muted: this.audio.isMuted(),
      musicMuted: this.audio.isMusicMuted(),
      toast: this.toast,
      flash: this.flash,
      cameraZoom: this.camZoom,
      progressRatio,
      playerX: this.playerPos.x,
      playerZ: this.playerPos.z,
      playerYaw: this.playerYaw,
    });
  }

  // =========================================================================
  // Event Handlers
  // =========================================================================
  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = Math.max(0.1, w / Math.max(1, h));
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    this.audio.unlock();
    const isFresh = !this.keys.has(e.code);
    this.keys.add(e.code);

    if (e.code === 'Escape' && isFresh) {
      if (this.phase === 'playing') this.setPaused(true);
      else if (this.phase === 'paused') this.setPaused(false);
      return;
    }

    if (this.phase !== 'playing') return;

    if (e.code === 'Space' && isFresh) {
      this.triggerJump();
    } else if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && isFresh) {
      this.triggerDash();
    } else if (e.code === 'KeyR' && isFresh) {
      this.respawnAtCheckpoint(true);
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handlePointerDown(e: PointerEvent): void {
    this.audio.unlock();
    this.isDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.renderer.domElement.style.cursor = 'grabbing';
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.isDragging) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.camYaw -= dx * 0.0068;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0055, 0.08, 1.08);
  }

  private handlePointerUp(): void {
    if (!this.isDragging) return;
    this.isDragging = false;
    this.renderer.domElement.style.cursor = 'grab';
  }

  private handleWheel(e: WheelEvent): void {
    if (this.phase !== 'playing') return;
    if (e.deltaY > 10) {
      this.camZoom = this.camZoom === 'near' ? 'normal' : 'far';
      this.pushHud(true);
    } else if (e.deltaY < -10) {
      this.camZoom = this.camZoom === 'far' ? 'normal' : 'near';
      this.pushHud(true);
    }
  }

  // =========================================================================
  // Public Control API for React UI
  // =========================================================================
  public startGame(): void {
    this.audio.unlock();
    this.audio.startMusic();
    this.phase = 'playing';
    this.camYaw = 0;
    this.camPitch = 0.34;
    this.audio.playCheckpoint();
    this.showToast('40 Welten! Erreiche die Olymp-Zitadelle!', 'info');
    this.pushHud(true);
  }

  public restartRun(): void {
    this.audio.unlock();
    this.stage = 1;
    this.highestStage = 1;
    this.coinsCollected = 0;
    this.elapsedTime = 0;
    this.deaths = 0;
    this.isNewBest = false;
    this.camYaw = 0;
    this.camPitch = 0.34;

    // Restore coins
    for (const c of this.course.coins) {
      c.collected = false;
      c.mesh.visible = true;
      c.mesh.position.copy(c.basePos);
    }
    // Restore checkpoints & crumble blocks
    for (const p of this.course.platforms) {
      if (p.kind === 'checkpoint') {
        const isStart = p.stageIndex === 1;
        p.activated = isStart;
        if (p.beaconMat) {
          p.beaconMat.color.setHex(isStart ? 0x10b981 : 0x38bdf8);
          p.beaconMat.emissive.setHex(isStart ? 0x059669 : 0x0284c7);
          p.beaconMat.emissiveIntensity = 0.65;
        }
      } else if (p.kind === 'crumble') {
        p.crumbleState = 'idle';
        p.crumbleTimer = 0;
        p.mesh.visible = true;
        p.mesh.position.copy(p.basePos);
        if (p.mainMat) p.mainMat.color.setHex(0xffffff);
      }
    }

    this.avatar.applySkin(this.skin);
    this.resetPlayerTo(this.course.spawnPos, this.course.spawnYaw);
    this.phase = 'playing';
    this.showToast('Neuer Lauf gestartet!', 'info');
    this.pushHud(true);
  }

  public respawnAtCheckpoint(showMsg = false): void {
    const cp = this.course.checkpoints.get(this.stage);
    this.resetPlayerTo(cp ? cp.pos : this.course.spawnPos, cp ? cp.yaw : this.course.spawnYaw);
    if (showMsg) {
      this.audio.playJump(false);
      this.showToast(`Zurück bei Checkpoint ${this.stage}`, 'info');
      this.pushHud(true);
    }
  }

  public teleportToStage(stageIndex: number): void {
    if (stageIndex < 1 || stageIndex > this.highestStage) return;
    const cp = this.course.checkpoints.get(stageIndex);
    if (!cp) return;
    this.stage = stageIndex;
    this.resetPlayerTo(cp.pos, cp.yaw);
    this.audio.playCheckpoint();
    const st = STAGES.find((s) => s.index === stageIndex);
    this.showToast(`Teleportiert: Stufe ${stageIndex} (${st?.name || ''})`, 'info');
    this.pushHud(true);
  }

  public setSkin(skinId: SkinId): void {
    this.audio.unlock();
    this.skin = skinId;
    this.avatar.applySkin(skinId);
    saveStats({
      bestTime: this.bestTime,
      totalCoinsEver: this.totalCoinsEver,
      selectedSkin: skinId,
    });
    const skin = SKINS.find((s) => s.id === skinId);
    if (this.phase === 'playing' && skin) {
      this.spawnBurst(new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.2, this.playerPos.z), skin.trail, 10, 5.5);
    }
    this.pushHud(true);
  }

  public setCameraZoom(zoom: 'near' | 'normal' | 'far'): void {
    this.camZoom = zoom;
    this.pushHud(true);
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.pushHud(true);
  }

  public toggleMusic(): void {
    this.audio.unlock();
    this.audio.toggleMusic();
    this.pushHud(true);
  }

  public setPaused(paused: boolean): void {
    if (paused && this.phase === 'playing') this.phase = 'paused';
    else if (!paused && this.phase === 'paused') this.phase = 'playing';
    this.pushHud(true);
  }

  public triggerJump(): void {
    this.audio.unlock();
    if (this.phase !== 'playing') return;
    this.jumpBufferTimer = JUMP_BUFFER_TIME;
  }

  public triggerDash(): void {
    this.audio.unlock();
    if (this.phase !== 'playing' || this.dashCooldown > 0 || this.dashTimer > 0) return;
    this.dashTimer = DASH_DURATION;
    this.dashCooldown = DASH_COOLDOWN;

    // Dash toward player facing or input direction
    if (_moveDir.lengthSq() > 0.05) {
      this.dashDir.copy(_moveDir).normalize();
    } else {
      this.dashDir.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
    }
    this.audio.playDash();
    this.camShake = 0.22;
    const skin = SKINS.find((s) => s.id === this.skin) || SKINS[0];
    this.spawnBurst(new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.1, this.playerPos.z), skin.trail, 12, 7.2);
  }

  public setVirtualInput(x: number, y: number): void {
    this.virtualMove.x = THREE.MathUtils.clamp(x, -1, 1);
    this.virtualMove.y = THREE.MathUtils.clamp(y, -1, 1);
  }

  public getCourse(): BuiltCourse {
    return this.course;
  }

  public dispose(): void {
    this.disposed = true;
    this.running = false;
    this.audio.stopMusic();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('pointerup', this.boundPointerUp);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.boundPointerDown);
    canvas.removeEventListener('wheel', this.boundWheel);
    canvas.removeEventListener('webglcontextlost', this.boundContextLost);
    canvas.removeEventListener('webglcontextrestored', this.boundContextRestored);

    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.particles = [];
    this.particleGeo.dispose();

    this.course.dispose();
    this.avatar.dispose();
    this.textures.dispose();
    this.pmremRT.dispose();
    this.renderer.dispose();

    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
