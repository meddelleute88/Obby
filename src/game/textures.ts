import * as THREE from 'three';

export interface ProceduralTextureLibrary {
  studMap: THREE.CanvasTexture;
  studBump: THREE.CanvasTexture;
  checkerMap: THREE.CanvasTexture;
  hazardStripeMap: THREE.CanvasTexture;
  lavaMap: THREE.CanvasTexture;
  boostChevronMap: THREE.CanvasTexture;
  crumbleMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  oceanBumpMap: THREE.CanvasTexture;
  faces: Record<'happy' | 'cool' | 'determined' | 'crown', THREE.CanvasTexture>;
  dispose: () => void;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  {
    colorSpace = THREE.SRGBColorSpace,
    repeat = false,
    anisotropy = 4,
  }: { colorSpace?: THREE.ColorSpace; repeat?: boolean; anisotropy?: number } = {},
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function cloneRepeatedTexture(base: THREE.CanvasTexture, repeatX: number, repeatY: number): THREE.CanvasTexture {
  const tex = base.clone();
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(Math.max(0.5, repeatX), Math.max(0.5, repeatY));
  tex.needsUpdate = true;
  return tex;
}

export function createTextureLibrary(maxAnisotropy: number): ProceduralTextureLibrary {
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));

  // 1. Iconic Roblox-inspired raised plastic stud albedo & bump maps (2x2 grid tile)
  const [studCanvas, sCtx] = makeCanvas(256);
  sCtx.fillStyle = '#e8e8e8';
  sCtx.fillRect(0, 0, 256, 256);

  // Subtle tile bevel seam
  sCtx.strokeStyle = 'rgba(0,0,0,0.08)';
  sCtx.lineWidth = 4;
  sCtx.strokeRect(2, 2, 252, 252);

  const [bumpCanvas, bCtx] = makeCanvas(256);
  bCtx.fillStyle = '#606060';
  bCtx.fillRect(0, 0, 256, 256);
  bCtx.strokeStyle = '#383838';
  bCtx.lineWidth = 4;
  bCtx.strokeRect(2, 2, 252, 252);

  const studCenters = [
    [64, 64],
    [192, 64],
    [64, 192],
    [192, 192],
  ];

  for (const [cx, cy] of studCenters) {
    // Albedo stud ring shadow
    sCtx.beginPath();
    sCtx.arc(cx, cy + 4, 39, 0, Math.PI * 2);
    sCtx.fillStyle = 'rgba(0,0,0,0.12)';
    sCtx.fill();

    // Raised stud body
    const grad = sCtx.createRadialGradient(cx - 10, cy - 12, 4, cx, cy, 38);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.75, '#e2e2e2');
    grad.addColorStop(1, '#c8c8c8');
    sCtx.beginPath();
    sCtx.arc(cx, cy, 36, 0, Math.PI * 2);
    sCtx.fillStyle = grad;
    sCtx.fill();

    // Inner recessed bevel ring
    sCtx.beginPath();
    sCtx.arc(cx, cy, 29, 0, Math.PI * 2);
    sCtx.strokeStyle = 'rgba(255,255,255,0.45)';
    sCtx.lineWidth = 2;
    sCtx.stroke();

    // Bump stud height
    const bGrad = bCtx.createRadialGradient(cx, cy, 28, cx, cy, 42);
    bGrad.addColorStop(0, '#f5f5f5');
    bGrad.addColorStop(0.78, '#dcdcdc');
    bGrad.addColorStop(1, '#606060');
    bCtx.beginPath();
    bCtx.arc(cx, cy, 42, 0, Math.PI * 2);
    bCtx.fillStyle = bGrad;
    bCtx.fill();
  }

  const studMap = configureTexture(studCanvas, { repeat: true, anisotropy: aniso });
  const studBump = configureTexture(bumpCanvas, {
    colorSpace: THREE.NoColorSpace,
    repeat: true,
    anisotropy: aniso,
  });

  // 2. Checkerboard checkpoint pad
  const [chkCanvas, cCtx] = makeCanvas(256);
  const cell = 64;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      cCtx.fillStyle = (x + y) % 2 === 0 ? '#f8fafc' : '#1e293b';
      cCtx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  cCtx.strokeStyle = '#10b981';
  cCtx.lineWidth = 10;
  cCtx.strokeRect(5, 5, 246, 246);
  const checkerMap = configureTexture(chkCanvas, { repeat: false, anisotropy: aniso });

  // 3. Hazard diagonal stripes (for sweepers & edges)
  const [hazCanvas, hCtx] = makeCanvas(256);
  hCtx.fillStyle = '#dc2626';
  hCtx.fillRect(0, 0, 256, 256);
  hCtx.fillStyle = '#fef08a';
  for (let i = -256; i < 512; i += 64) {
    hCtx.beginPath();
    hCtx.moveTo(i, 0);
    hCtx.lineTo(i + 30, 0);
    hCtx.lineTo(i + 30 + 256, 256);
    hCtx.lineTo(i + 256, 256);
    hCtx.closePath();
    hCtx.fill();
  }
  const hazardStripeMap = configureTexture(hazCanvas, { repeat: true, anisotropy: aniso });

  // 4. Molten Lava texture (warm oranges, deep crimson crusts, glowing yellow veins)
  const [lavaCanvas, lCtx] = makeCanvas(256);
  lCtx.fillStyle = '#7c2d12';
  lCtx.fillRect(0, 0, 256, 256);
  const lavaCells = [
    [40, 40, 48, '#f97316'],
    [150, 55, 56, '#ea580c'],
    [220, 140, 44, '#f59e0b'],
    [70, 160, 62, '#fb923c'],
    [175, 210, 45, '#facc15'],
    [20, 220, 42, '#f97316'],
    [118, 120, 38, '#fde047'],
    [210, 20, 32, '#fbbf24'],
  ] as const;
  for (const [x, y, r, color] of lavaCells) {
    const g = lCtx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(0.65, '#dc2626');
    g.addColorStop(1, 'rgba(124,45,18,0)');
    lCtx.fillStyle = g;
    lCtx.beginPath();
    lCtx.arc(x, y, r, 0, Math.PI * 2);
    lCtx.fill();
  }
  // Glowing magma veins
  lCtx.strokeStyle = '#fef08a';
  lCtx.lineWidth = 5;
  lCtx.globalAlpha = 0.7;
  lCtx.beginPath();
  lCtx.moveTo(0, 80);
  lCtx.bezierCurveTo(70, 40, 130, 140, 256, 80);
  lCtx.moveTo(0, 200);
  lCtx.bezierCurveTo(90, 240, 170, 150, 256, 200);
  lCtx.stroke();
  lCtx.globalAlpha = 1;
  const lavaMap = configureTexture(lavaCanvas, { repeat: true, anisotropy: aniso });

  // 5. Speed boost chevron texture
  const [boostCanvas, boCtx] = makeCanvas(256);
  boCtx.fillStyle = '#0ea5e9';
  boCtx.fillRect(0, 0, 256, 256);
  boCtx.fillStyle = '#e0f2fe';
  for (let y = -64; y < 320; y += 64) {
    boCtx.beginPath();
    boCtx.moveTo(20, y + 48);
    boCtx.lineTo(128, y + 10);
    boCtx.lineTo(236, y + 48);
    boCtx.lineTo(236, y + 70);
    boCtx.lineTo(128, y + 32);
    boCtx.lineTo(20, y + 70);
    boCtx.closePath();
    boCtx.fill();
  }
  const boostChevronMap = configureTexture(boostCanvas, { repeat: true, anisotropy: aniso });

  // 6. Crumble cracked block texture
  const [crumCanvas, crCtx] = makeCanvas(256);
  crCtx.fillStyle = '#fb7185';
  crCtx.fillRect(0, 0, 256, 256);
  crCtx.strokeStyle = '#881337';
  crCtx.lineWidth = 7;
  crCtx.lineJoin = 'round';
  crCtx.strokeRect(4, 4, 248, 248);
  crCtx.beginPath();
  crCtx.moveTo(30, 20);
  crCtx.lineTo(100, 95);
  crCtx.lineTo(160, 75);
  crCtx.lineTo(230, 140);
  crCtx.moveTo(100, 95);
  crCtx.lineTo(80, 175);
  crCtx.lineTo(145, 225);
  crCtx.moveTo(160, 75);
  crCtx.lineTo(190, 20);
  crCtx.moveTo(80, 175);
  crCtx.lineTo(18, 210);
  crCtx.stroke();
  const crumbleMap = configureTexture(crumCanvas, { repeat: false, anisotropy: aniso });

  // 7. Soft radial contact shadow
  const [shCanvas, shCtx] = makeCanvas(128);
  const shGrad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(10, 20, 40, 0.58)');
  shGrad.addColorStop(0.55, 'rgba(10, 20, 40, 0.25)');
  shGrad.addColorStop(1, 'rgba(10, 20, 40, 0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = configureTexture(shCanvas, { repeat: false, anisotropy: 1 });

  // 8. Ocean wave bump map
  const [ocCanvas, oCtx] = makeCanvas(256);
  oCtx.fillStyle = '#808080';
  oCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 42; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const rx = 20 + (i % 4) * 14;
    const ry = 8 + (i % 3) * 6;
    const wg = oCtx.createRadialGradient(x, y, 2, x, y, rx);
    wg.addColorStop(0, '#c8c8c8');
    wg.addColorStop(1, 'rgba(128,128,128,0)');
    oCtx.fillStyle = wg;
    oCtx.beginPath();
    oCtx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    oCtx.fill();
  }
  const oceanBumpMap = configureTexture(ocCanvas, {
    colorSpace: THREE.NoColorSpace,
    repeat: true,
    anisotropy: 2,
  });

  // 9. Avatar expressive face textures
  function makeFace(variant: 'happy' | 'cool' | 'determined' | 'crown'): THREE.CanvasTexture {
    const [fc, fCtx] = makeCanvas(256);
    fCtx.clearRect(0, 0, 256, 256);

    if (variant === 'cool') {
      // Iconic shades
      fCtx.fillStyle = '#0f172a';
      fCtx.fillRect(36, 86, 82, 48);
      fCtx.fillRect(138, 86, 82, 48);
      fCtx.fillRect(114, 96, 28, 16);
      fCtx.fillStyle = 'rgba(255,255,255,0.45)';
      fCtx.fillRect(48, 94, 18, 10);
      fCtx.fillRect(150, 94, 18, 10);
      // Confident smirk
      fCtx.strokeStyle = '#0f172a';
      fCtx.lineWidth = 10;
      fCtx.lineCap = 'round';
      fCtx.beginPath();
      fCtx.arc(128, 152, 34, 0.25, Math.PI - 0.55);
      fCtx.stroke();
    } else if (variant === 'determined') {
      fCtx.fillStyle = '#0f172a';
      fCtx.beginPath();
      fCtx.ellipse(90, 114, 12, 16, 0, 0, Math.PI * 2);
      fCtx.ellipse(166, 114, 12, 16, 0, 0, Math.PI * 2);
      fCtx.fill();
      fCtx.fillStyle = '#ffffff';
      fCtx.beginPath();
      fCtx.arc(94, 108, 4, 0, Math.PI * 2);
      fCtx.arc(170, 108, 4, 0, Math.PI * 2);
      fCtx.fill();
      // Determined brows
      fCtx.strokeStyle = '#0f172a';
      fCtx.lineWidth = 10;
      fCtx.lineCap = 'round';
      fCtx.beginPath();
      fCtx.moveTo(64, 80);
      fCtx.lineTo(110, 94);
      fCtx.moveTo(192, 80);
      fCtx.lineTo(146, 94);
      fCtx.stroke();
      // Big grin
      fCtx.beginPath();
      fCtx.arc(128, 150, 32, 0.2, Math.PI - 0.2);
      fCtx.stroke();
    } else if (variant === 'crown') {
      // Sparkle star eyes
      fCtx.fillStyle = '#0f172a';
      fCtx.beginPath();
      fCtx.ellipse(88, 112, 13, 18, 0, 0, Math.PI * 2);
      fCtx.ellipse(168, 112, 13, 18, 0, 0, Math.PI * 2);
      fCtx.fill();
      fCtx.fillStyle = '#fef08a';
      fCtx.beginPath();
      fCtx.arc(92, 105, 6, 0, Math.PI * 2);
      fCtx.arc(172, 105, 6, 0, Math.PI * 2);
      fCtx.fill();
      // Rosy cheeks
      fCtx.fillStyle = 'rgba(249, 115, 22, 0.35)';
      fCtx.beginPath();
      fCtx.ellipse(62, 146, 18, 10, 0, 0, Math.PI * 2);
      fCtx.ellipse(194, 146, 18, 10, 0, 0, Math.PI * 2);
      fCtx.fill();
      // Wide smile
      fCtx.strokeStyle = '#0f172a';
      fCtx.lineWidth = 11;
      fCtx.lineCap = 'round';
      fCtx.beginPath();
      fCtx.arc(128, 142, 42, 0.15, Math.PI - 0.15);
      fCtx.stroke();
    } else {
      // Classic happy Roblox-style face
      fCtx.fillStyle = '#111827';
      fCtx.beginPath();
      fCtx.ellipse(88, 112, 12, 17, 0, 0, Math.PI * 2);
      fCtx.ellipse(168, 112, 12, 17, 0, 0, Math.PI * 2);
      fCtx.fill();
      // Eye shines
      fCtx.fillStyle = '#ffffff';
      fCtx.beginPath();
      fCtx.arc(92, 106, 4.5, 0, Math.PI * 2);
      fCtx.arc(172, 106, 4.5, 0, Math.PI * 2);
      fCtx.fill();
      // Classic smile
      fCtx.strokeStyle = '#111827';
      fCtx.lineWidth = 11;
      fCtx.lineCap = 'round';
      fCtx.beginPath();
      fCtx.arc(128, 138, 44, 0.2, Math.PI - 0.2);
      fCtx.stroke();
    }

    return configureTexture(fc, { repeat: false, anisotropy: aniso });
  }

  const faces = {
    happy: makeFace('happy'),
    cool: makeFace('cool'),
    determined: makeFace('determined'),
    crown: makeFace('crown'),
  };

  return {
    studMap,
    studBump,
    checkerMap,
    hazardStripeMap,
    lavaMap,
    boostChevronMap,
    crumbleMap,
    contactShadowMap,
    oceanBumpMap,
    faces,
    dispose: () => {
      studMap.dispose();
      studBump.dispose();
      checkerMap.dispose();
      hazardStripeMap.dispose();
      lavaMap.dispose();
      boostChevronMap.dispose();
      crumbleMap.dispose();
      contactShadowMap.dispose();
      oceanBumpMap.dispose();
      Object.values(faces).forEach((t) => t.dispose());
    },
  };
}
