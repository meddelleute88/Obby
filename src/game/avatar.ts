import * as THREE from 'three';
import { ProceduralTextureLibrary } from './textures';
import { SkinDefinition, SKINS, SkinId } from './types';

export interface AvatarRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  capGroup: THREE.Group;
  crownGroup: THREE.Group;
  shadowDisc: THREE.Mesh;
  materials: {
    head: THREE.MeshStandardMaterial;
    torso: THREE.MeshStandardMaterial;
    accent: THREE.MeshStandardMaterial;
    arms: THREE.MeshStandardMaterial;
    legs: THREE.MeshStandardMaterial;
    shoes: THREE.MeshStandardMaterial;
    cap: THREE.MeshStandardMaterial;
    hatBand: THREE.MeshStandardMaterial;
    face: THREE.MeshBasicMaterial;
  };
  applySkin: (skinId: SkinId) => void;
  updateAnimation: (params: {
    dt: number;
    time: number;
    speed: number;
    grounded: boolean;
    verticalVel: number;
    dashing: boolean;
    flipAngle: number;
    squash: number;
    victory: boolean;
  }) => void;
  dispose: () => void;
}

export function createAvatar(textures: ProceduralTextureLibrary, initialSkin: SkinId = 'classic'): AvatarRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const materials = {
    head: new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.35, metalness: 0.08 }),
    torso: new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.36, metalness: 0.08 }),
    accent: new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.25, metalness: 0.25 }),
    arms: new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.35, metalness: 0.08 }),
    legs: new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.42, metalness: 0.05 }),
    shoes: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.1 }),
    cap: new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.32, metalness: 0.12 }),
    hatBand: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.1 }),
    face: new THREE.MeshBasicMaterial({
      map: textures.faces.happy,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  };

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.18,
    metalness: 0.85,
    emissive: 0x713f12,
    emissiveIntensity: 0.25,
  });

  const makeBox = (w: number, h: number, d: number, mat: THREE.Material, cast = true) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    return mesh;
  };

  // Legs pivot at hip (y = 0.88 above root bottom)
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.23, 0.88, 0);
  const leftLegMesh = makeBox(0.42, 0.68, 0.44, materials.legs);
  leftLegMesh.position.set(0, -0.34, 0);
  leftLegPivot.add(leftLegMesh);
  const leftShoe = makeBox(0.44, 0.2, 0.52, materials.shoes);
  leftShoe.position.set(0, -0.78, -0.04); // toes face -Z (forward)
  leftLegPivot.add(leftShoe);
  bodyPivot.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.23, 0.88, 0);
  const rightLegMesh = makeBox(0.42, 0.68, 0.44, materials.legs);
  rightLegMesh.position.set(0, -0.34, 0);
  rightLegPivot.add(rightLegMesh);
  const rightShoe = makeBox(0.44, 0.2, 0.52, materials.shoes);
  rightShoe.position.set(0, -0.78, -0.04);
  rightLegPivot.add(rightShoe);
  bodyPivot.add(rightLegPivot);

  // Torso (primary silhouette)
  const torso = makeBox(0.92, 0.9, 0.5, materials.torso);
  torso.position.set(0, 1.33, 0);
  bodyPivot.add(torso);

  // Belt & buckle accent
  const belt = makeBox(0.95, 0.14, 0.53, materials.shoes);
  belt.position.set(0, 0.95, 0);
  bodyPivot.add(belt);
  const buckle = makeBox(0.24, 0.15, 0.08, materials.accent);
  buckle.position.set(0, 0.95, -0.25);
  bodyPivot.add(buckle);

  // Chest stripe / collar emblem (front faces -Z)
  const chestTrim = makeBox(0.62, 0.26, 0.06, materials.accent);
  chestTrim.position.set(0, 1.46, -0.25);
  bodyPivot.add(chestTrim);

  // Cute mini adventure backpack (on +Z back so player sees rich detail from chase cam!)
  const backpack = makeBox(0.66, 0.62, 0.26, materials.accent);
  backpack.position.set(0, 1.34, 0.35);
  bodyPivot.add(backpack);
  const packFlap = makeBox(0.68, 0.18, 0.28, materials.hatBand);
  packFlap.position.set(0, 1.59, 0.35);
  bodyPivot.add(packFlap);
  const packBadge = makeBox(0.18, 0.16, 0.06, materials.cap);
  packBadge.position.set(0, 1.46, 0.49);
  bodyPivot.add(packBadge);

  // Arms pivoted at shoulder
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.68, 1.66, 0);
  const leftArmMesh = makeBox(0.38, 0.72, 0.4, materials.arms);
  leftArmMesh.position.set(0, -0.32, 0);
  leftArmPivot.add(leftArmMesh);
  const leftSleeve = makeBox(0.41, 0.26, 0.43, materials.torso);
  leftSleeve.position.set(0, -0.05, 0);
  leftArmPivot.add(leftSleeve);
  bodyPivot.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.68, 1.66, 0);
  const rightArmMesh = makeBox(0.38, 0.72, 0.4, materials.arms);
  rightArmMesh.position.set(0, -0.32, 0);
  rightArmPivot.add(rightArmMesh);
  const rightSleeve = makeBox(0.41, 0.26, 0.43, materials.torso);
  rightSleeve.position.set(0, -0.05, 0);
  rightArmPivot.add(rightSleeve);
  bodyPivot.add(rightArmPivot);

  // Head pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.82, 0);
  bodyPivot.add(headPivot);

  // Classic Roblox cylinder-rounded blocky head
  const headMesh = makeBox(0.68, 0.62, 0.66, materials.head);
  headMesh.position.set(0, 0.34, 0);
  headPivot.add(headMesh);

  // Expressive face plane on front (-Z)
  const faceGeo = new THREE.PlaneGeometry(0.58, 0.52);
  const faceMesh = new THREE.Mesh(faceGeo, materials.face);
  faceMesh.position.set(0, 0.33, -0.335);
  faceMesh.rotation.y = Math.PI; // face forward (-Z)
  headPivot.add(faceMesh);

  // Baseball cap accessory
  const capGroup = new THREE.Group();
  const capDome = makeBox(0.73, 0.24, 0.71, materials.cap);
  capDome.position.set(0, 0.64, 0);
  capGroup.add(capDome);
  const capBand = makeBox(0.75, 0.08, 0.73, materials.hatBand);
  capBand.position.set(0, 0.54, 0);
  capGroup.add(capBand);
  const capBrim = makeBox(0.7, 0.06, 0.34, materials.cap);
  capBrim.position.set(0, 0.53, -0.46);
  capGroup.add(capBrim);
  const capTopStud = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12), materials.hatBand);
  capTopStud.position.set(0, 0.78, 0);
  capGroup.add(capTopStud);
  headPivot.add(capGroup);

  // Golden crown accessory (for Champion skin or victory!)
  const crownGroup = new THREE.Group();
  const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.32, 0.18, 6), goldMat);
  crownBase.position.set(0, 0.68, 0);
  crownGroup.add(crownBase);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 4), goldMat);
    spike.position.set(Math.cos(a) * 0.29, 0.85, Math.sin(a) * 0.29);
    crownGroup.add(spike);
  }
  crownGroup.visible = false;
  headPivot.add(crownGroup);

  // Soft radial contact shadow under avatar
  const shadowGeo = new THREE.PlaneGeometry(1.7, 1.7);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.position.y = 0.03;
  shadowDisc.renderOrder = 2;
  root.add(shadowDisc);

  let walkPhase = 0;

  const applySkin = (skinId: SkinId) => {
    const skin: SkinDefinition = SKINS.find((s) => s.id === skinId) || SKINS[0];
    materials.head.color.setHex(skin.head);
    materials.torso.color.setHex(skin.torso);
    materials.accent.color.setHex(skin.accent);
    materials.arms.color.setHex(skin.arms);
    materials.legs.color.setHex(skin.legs);
    materials.shoes.color.setHex(skin.shoes);
    materials.cap.color.setHex(skin.cap);
    materials.hatBand.color.setHex(skin.hatBand);
    materials.face.map = textures.faces[skin.faceVariant];
    materials.face.needsUpdate = true;

    materials.torso.metalness = skin.metalness;
    materials.torso.roughness = skin.roughness;
    materials.accent.metalness = Math.min(0.9, skin.metalness + 0.15);
    materials.accent.roughness = Math.max(0.18, skin.roughness - 0.08);
    materials.legs.metalness = skin.metalness * 0.6;

    const showCrown = skin.faceVariant === 'crown';
    crownGroup.visible = showCrown;
    capGroup.visible = !showCrown;
  };

  applySkin(initialSkin);

  const updateAnimation: AvatarRig['updateAnimation'] = ({
    dt,
    time,
    speed,
    grounded,
    verticalVel,
    dashing,
    flipAngle,
    squash,
    victory,
  }) => {
    // Squash & stretch volume-preserving scale
    const sy = THREE.MathUtils.clamp(1 + squash, 0.72, 1.32);
    const sxz = 1 / Math.sqrt(sy);
    bodyPivot.scale.set(sxz, sy, sxz);

    if (victory) {
      // Celebratory jump & wave
      const bounce = Math.abs(Math.sin(time * 7.5)) * 0.55;
      bodyPivot.position.y = bounce;
      bodyPivot.rotation.x = 0;
      leftArmPivot.rotation.x = Math.PI - 0.35 + Math.sin(time * 12) * 0.25;
      rightArmPivot.rotation.x = Math.PI - 0.35 - Math.sin(time * 12) * 0.25;
      leftLegPivot.rotation.x = Math.sin(time * 7.5) * 0.25;
      rightLegPivot.rotation.x = -Math.sin(time * 7.5) * 0.25;
      headPivot.rotation.y = Math.sin(time * 3) * 0.2;
      crownGroup.visible = true;
      capGroup.visible = false;
      return;
    }

    bodyPivot.position.y = 0;

    if (dashing) {
      bodyPivot.rotation.x = -0.35;
      leftArmPivot.rotation.x = 0.9;
      rightArmPivot.rotation.x = 0.9;
      leftLegPivot.rotation.x = 0.55;
      rightLegPivot.rotation.x = -0.3;
      headPivot.rotation.x = 0.25;
      return;
    }

    if (!grounded) {
      // Double-jump forward tuck spin
      bodyPivot.rotation.x = flipAngle;
      const airLift = THREE.MathUtils.clamp(verticalVel * 0.08, -0.5, 0.8);
      leftArmPivot.rotation.x = -2.2 + airLift * 0.3;
      rightArmPivot.rotation.x = -2.2 + airLift * 0.3;
      leftLegPivot.rotation.x = -0.55;
      rightLegPivot.rotation.x = 0.45;
      headPivot.rotation.x = 0.1;
      return;
    }

    bodyPivot.rotation.x = THREE.MathUtils.damp(bodyPivot.rotation.x, 0, 14, dt);
    headPivot.rotation.x = THREE.MathUtils.damp(headPivot.rotation.x, 0, 12, dt);

    const runFactor = THREE.MathUtils.clamp(speed / 12, 0, 1.3);
    if (runFactor > 0.08) {
      walkPhase += dt * (8 + runFactor * 8);
      const swing = Math.sin(walkPhase) * (0.45 + runFactor * 0.52);
      leftLegPivot.rotation.x = swing;
      rightLegPivot.rotation.x = -swing;
      leftArmPivot.rotation.x = -swing * 0.95;
      rightArmPivot.rotation.x = swing * 0.95;
      bodyPivot.position.y = Math.abs(Math.cos(walkPhase)) * 0.08 * runFactor;
      headPivot.rotation.y = Math.sin(walkPhase * 0.5) * 0.06;
    } else {
      // Calm idle breathing
      const breath = Math.sin(time * 2.4);
      leftLegPivot.rotation.x = THREE.MathUtils.damp(leftLegPivot.rotation.x, 0, 10, dt);
      rightLegPivot.rotation.x = THREE.MathUtils.damp(rightLegPivot.rotation.x, 0, 10, dt);
      leftArmPivot.rotation.x = THREE.MathUtils.damp(leftArmPivot.rotation.x, breath * 0.05, 10, dt);
      rightArmPivot.rotation.x = THREE.MathUtils.damp(rightArmPivot.rotation.x, -breath * 0.05, 10, dt);
      headPivot.rotation.y = THREE.MathUtils.damp(headPivot.rotation.y, breath * 0.07, 6, dt);
      bodyPivot.position.y = Math.max(0, breath) * 0.03;
    }
  };

  const dispose = () => {
    root.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        (child as THREE.Mesh).geometry.dispose();
      }
    });
    Object.values(materials).forEach((m) => m.dispose());
    goldMat.dispose();
    shadowMat.dispose();
  };

  return {
    root,
    bodyPivot,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    capGroup,
    crownGroup,
    shadowDisc,
    materials,
    applySkin,
    updateAnimation,
    dispose,
  };
}
