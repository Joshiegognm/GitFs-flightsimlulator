import * as THREE from "three";
import { createAircraftModel } from "./aircraft";

export interface AirportWorld {
  bridge: THREE.Group;
  bridgeAngle: number;
  getGroundHeight: (x: number, z: number) => number;
  update: (delta: number, deployed: boolean) => void;
}

const seeded = (seed: number) => {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
};

function makeNoiseTexture(kind: "grass" | "asphalt", size = 1024): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas texture could not be created");
  let seed = kind === "grass" ? 40291 : 91743;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const image = ctx.createImageData(size, size);
  const grass = kind === "grass";
  for (let i = 0; i < image.data.length; i += 4) {
    const broad = random();
    const grain = (random() - 0.5) * (grass ? 22 : 16);
    const mottling = (Math.sin((i / 4 % size) * 0.035) + Math.cos(Math.floor(i / 4 / size) * 0.026)) * 5;
    if (grass) {
      image.data[i] = 35 + broad * 29 + grain + mottling;
      image.data[i + 1] = 64 + broad * 45 + grain + mottling;
      image.data[i + 2] = 28 + broad * 24 + grain * 0.45;
    } else {
      const value = 47 + broad * 25 + grain * 0.7 + mottling * 0.5;
      image.data[i] = value * 0.92;
      image.data[i + 1] = value * 0.96;
      image.data[i + 2] = value;
    }
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  if (grass) {
    const patches = ["#395d37", "#597344", "#73804b", "#827d50", "#48643e", "#64794a"];
    for (let i = 0; i < 420; i += 1) {
      const x = random() * size, y = random() * size;
      ctx.beginPath();
      ctx.ellipse(x, y, 5 + random() * 40, 4 + random() * 26, random() * Math.PI, 0, Math.PI * 2);
      ctx.fillStyle = patches[Math.floor(random() * patches.length)];
      ctx.globalAlpha = 0.06 + random() * 0.12;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 14500; i += 1) {
      const x = random() * size, y = random() * size;
      ctx.strokeStyle = random() > 0.5 ? "rgba(149,169,91,0.3)" : "rgba(20,47,24,0.24)";
      ctx.lineWidth = 0.5 + random() * 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (random() - 0.5) * 3, y - 2 - random() * 7);
      ctx.stroke();
    }
    for (let i = 0; i < 420; i += 1) {
      ctx.fillStyle = "rgba(181,158,106," + (0.035 + random() * 0.08) + ")";
      ctx.beginPath(); ctx.arc(random() * size, random() * size, 1 + random() * 2.8, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    ctx.globalAlpha = 0.1;
    for (let i = 0; i < 320; i += 1) {
      const y = random() * size, x = random() * size;
      ctx.strokeStyle = random() > 0.5 ? "#9da6a3" : "#222b2d";
      ctx.lineWidth = 0.45 + random() * 0.85;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 3 + random() * 38, y + (random() - 0.5) * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 1500; i += 1) {
      ctx.fillStyle = random() > 0.5 ? "rgba(192,192,183,0.08)" : "rgba(16,21,23,0.08)";
      ctx.fillRect(random() * size, random() * size, 0.5 + random() * 2.1, 0.5 + random() * 1.3);
    }
    ctx.strokeStyle = "rgba(18,23,25,0.22)";
    ctx.lineWidth = 2;
    for (let y = 96; y < size; y += 192) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(size, y + (random() - 0.5) * 5); ctx.stroke();
    }
    // Keep the broad runway surface neutral; tyre wear is localized at touchdown zones.
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function makeSurfaceDetailTexture(size = 512): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Surface detail texture could not be created");
  let seed = 55091;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const image = ctx.createImageData(size, size);
  for (let i = 0; i < image.data.length; i += 4) {
    const value = 154 + random() * 78;
    image.data[i] = value; image.data[i + 1] = value; image.data[i + 2] = value; image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  ctx.globalAlpha = 0.09; ctx.strokeStyle = "#555b5b"; ctx.lineWidth = 1;
  for (let y = 42; y < size; y += 86) {
    ctx.beginPath(); ctx.moveTo(0, y + (random() - 0.5) * 3); ctx.lineTo(size, y + (random() - 0.5) * 3); ctx.stroke();
  }
  for (let i = 0; i < 115; i += 1) {
    const x = random() * size, y = random() * size;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (random() - 0.5) * 34, y + 3 + random() * 12); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping; texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.NoColorSpace; texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter; texture.anisotropy = 8;
  return texture;
}

function makeRubberMarkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128; canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Runway wear texture could not be created");
  let seed = 30119;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let lane = 0; lane < 8; lane += 1) {
    const x = 42 + lane * 6 + (random() - 0.5) * 7;
    ctx.beginPath();
    ctx.moveTo(x, 18 + random() * 50);
    ctx.bezierCurveTo(x + (random() - 0.5) * 9, 160, x + (random() - 0.5) * 8, 330, x + (random() - 0.5) * 5, 492);
    ctx.strokeStyle = "rgba(13,17,18," + (0.12 + random() * 0.2) + ")";
    ctx.lineWidth = 1.5 + random() * 5.5;
    ctx.lineCap = "round";
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping; texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = THREE.SRGBColorSpace; texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter;
  return texture;
}

function makeWaterNormalTexture(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Water normal texture could not be created");
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4;
      const waveA = Math.sin(x * 0.11 + Math.sin(y * 0.045) * 2.1);
      const waveB = Math.cos(y * 0.13 + Math.sin(x * 0.035) * 1.8);
      image.data[i] = 128 + waveA * 17; image.data[i + 1] = 128 + waveB * 17;
      image.data[i + 2] = 250; image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping; texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(64, 64); texture.colorSpace = THREE.NoColorSpace;
  texture.generateMipmaps = true; texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter; texture.anisotropy = 8;
  return texture;
}

function makeAirportEnvironmentMap(): THREE.CanvasTexture {
  // A seamless tropical equirectangular sky gives water and painted surfaces coherent reflections.
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Airport environment map could not be created");

  const sky = ctx.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, "#3978a6");
  sky.addColorStop(0.26, "#6fa8c8");
  sky.addColorStop(0.43, "#a8c8d2");
  sky.addColorStop(0.51, "#d6d8cd");
  sky.addColorStop(0.57, "#789b9a");
  sky.addColorStop(1, "#214e5d");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 512);

  const rand = seeded(120612);
  for (let i = 0; i < 34; i += 1) {
    const x = rand() * 1024;
    const y = 55 + rand() * 145;
    const rx = 18 + rand() * 105;
    const ry = 4 + rand() * 15;
    const cloud = ctx.createRadialGradient(x, y, 1, x, y, rx);
    cloud.addColorStop(0, "rgba(245,249,245,0.17)");
    cloud.addColorStop(0.56, "rgba(235,243,240,0.07)");
    cloud.addColorStop(1, "rgba(235,243,240,0)");
    ctx.fillStyle = cloud;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, (rand() - 0.5) * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }
  const horizon = ctx.createLinearGradient(0, 225, 0, 330);
  horizon.addColorStop(0, "rgba(246,235,211,0)");
  horizon.addColorStop(0.48, "rgba(239,230,208,0.28)");
  horizon.addColorStop(1, "rgba(239,230,208,0)");
  ctx.fillStyle = horizon;
  ctx.fillRect(0, 220, 1024, 120);

  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}


function makeSatelliteTerrainTexture(size = 1024): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Terrain texture canvas could not be created");
  let seed = 781203;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const gradient = ctx.createLinearGradient(0, 0, size, size);
  gradient.addColorStop(0, "#496447");
  gradient.addColorStop(0.34, "#737452");
  gradient.addColorStop(0.62, "#3c5d42");
  gradient.addColorStop(1, "#6f6849");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const fields = ["#34573b", "#45633e", "#5f6842", "#79734c", "#8a7b57", "#526346", "#2f4f39", "#77755a", "#3e5947", "#a18b63"];
  for (let i = 0; i < 220; i += 1) {
    const cx = random() * size, cy = random() * size;
    const rx = 12 + random() * 92, ry = 8 + random() * 66;
    const sides = 5 + Math.floor(random() * 5), phase = random() * Math.PI * 2;
    ctx.beginPath();
    for (let j = 0; j < sides; j += 1) {
      const angle = phase + j * Math.PI * 2 / sides;
      const radius = 0.68 + random() * 0.55;
      const px = cx + Math.cos(angle) * rx * radius;
      const py = cy + Math.sin(angle) * ry * radius;
      if (j === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = fields[Math.floor(random() * fields.length)];
    ctx.globalAlpha = 0.045 + random() * 0.09;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 66; i += 1) {
    const sx = random() * size, sy = random() * size;
    const ex = sx + (random() - 0.5) * 440, ey = sy + (random() - 0.5) * 440;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo((sx + ex) / 2 + (random() - 0.5) * 90, (sy + ey) / 2 + (random() - 0.5) * 90, ex, ey);
    ctx.strokeStyle = i % 5 === 0 ? "#c5b78b" : "#c0ba9b";
    ctx.globalAlpha = i % 5 === 0 ? 0.16 : 0.07;
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 2; i += 1) {
    const y = 170 + i * 330;
    ctx.beginPath();
    ctx.moveTo(-30, y);
    ctx.bezierCurveTo(200, y - 65, 280, y + 88, 490, y + 10);
    ctx.bezierCurveTo(690, y - 80, 800, y + 100, size + 30, y - 20);
    ctx.strokeStyle = "#3d666e";
    ctx.lineWidth = 6;
    ctx.globalAlpha = 0.17;
    ctx.stroke();
    ctx.strokeStyle = "#6b8d85";
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = 0.1;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const noise = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < noise.data.length; i += 4) {
    const n = (random() - 0.5) * 13;
    noise.data[i] = THREE.MathUtils.clamp(noise.data[i] + n, 0, 255);
    noise.data[i + 1] = THREE.MathUtils.clamp(noise.data[i + 1] + n, 0, 255);
    noise.data[i + 2] = THREE.MathUtils.clamp(noise.data[i + 2] + n * 0.72, 0, 255);
  }
  ctx.putImageData(noise, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function makeTextTexture(text: string, width = 512, height = 256, color = "#f7f8f5"): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Text texture could not be created");
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = color;
  ctx.font = "900 150px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, width / 2, height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addBox(
  parent: THREE.Object3D,
  size: [number, number, number],
  position: [number, number, number],
  material: THREE.Material,
  options: { cast?: boolean; receive?: boolean; rotationY?: number } = {}
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  mesh.rotation.y = options.rotationY || 0;
  mesh.castShadow = options.cast ?? true;
  mesh.receiveShadow = options.receive ?? true;
  parent.add(mesh);
  return mesh;
}

function makeMaterial(color: THREE.ColorRepresentation, roughness = 0.8, metalness = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function addRoadLine(
  parent: THREE.Object3D,
  points: THREE.Vector3[],
  color: THREE.ColorRepresentation,
  radius = 0.48
) {
  const curve = new THREE.CatmullRomCurve3(points);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(20, points.length * 8), radius, 6, false), makeMaterial(color, 0.92));
  mesh.position.y = 0.28;
  mesh.receiveShadow = true;
  parent.add(mesh);
}

function makeBuilding(
  parent: THREE.Object3D,
  x: number,
  z: number,
  width: number,
  depth: number,
  height: number,
  color: THREE.ColorRepresentation,
  seed: number,
  city = false
) {
  const wall = makeMaterial(color, 0.9);
  const roof = makeMaterial(city ? 0x5a5d5b : 0x3a4449, 0.78);
  const baseY = 0.2;
  const body = addBox(parent, [width, height, depth], [x, baseY + height / 2, z], wall);
  addBox(parent, [width + 1.5, 1.1, depth + 1.5], [x, baseY + height + 0.5, z], roof);

  // Windows are instanced so the distant city stays detailed without thousands of draw calls.
  const floors = Math.max(1, Math.floor(height / 4.6));
  const columns = Math.max(2, Math.floor(width / (city ? 5.5 : 7)));
  const windowWidth = Math.min(city ? 2.8 : 4.5, width / columns * 0.62);
  const windowCount = columns * floors * (depth > 16 ? 2 : 1);
  const windowGeometry = new THREE.BoxGeometry(1, 1, 0.14);
  const windowMaterial = makeMaterial(city ? 0x526d79 : 0x7898a1, 0.22, 0.22);
  const windows = new THREE.InstancedMesh(windowGeometry, windowMaterial, windowCount);
  windows.castShadow = false;
  windows.receiveShadow = false;
  const dummy = new THREE.Object3D();
  let index = 0;
  for (let floor = 0; floor < floors; floor += 1) {
    for (let col = 0; col < columns; col += 1) {
      const wx = x - width / 2 + (col + 0.5) * width / columns;
      const wy = baseY + 2 + floor * (height - 2) / floors;
      dummy.position.set(wx, wy, z - depth / 2 - 0.08);
      dummy.scale.set(windowWidth, 1.55, 1);
      dummy.updateMatrix();
      windows.setMatrixAt(index++, dummy.matrix);
      if (depth > 16) {
        dummy.position.z = z + depth / 2 + 0.08;
        dummy.updateMatrix();
        windows.setMatrixAt(index++, dummy.matrix);
      }
    }
  }
  windows.count = index;
  windows.instanceMatrix.needsUpdate = true;
  parent.add(windows);
  if (city && height > 16) {
    addBox(parent, [width * 0.62, 0.6, 1.2], [x, baseY + height + 1.35, z], makeMaterial(0x30383c, 0.8));
  }
  return body;
}

function addPalm(parent: THREE.Object3D, x: number, z: number, scale: number, rotation: number) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  group.scale.setScalar(scale);
  parent.add(group);
  const trunkMat = makeMaterial(0x765337, 1);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.72, 10.2, 9, 5), trunkMat);
  trunk.position.y = 5.1;
  trunk.castShadow = true;
  group.add(trunk);

  const leafGeo = new THREE.ConeGeometry(0.52, 7.6, 6, 1);
  const leafMat = makeMaterial(0x4e7948, 0.95);
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, 9);
  const dummy = new THREE.Object3D();
  const crown = new THREE.Vector3(0, 10.05, 0);
  for (let i = 0; i < 9; i += 1) {
    const angle = (i / 9) * Math.PI * 2;
    const direction = new THREE.Vector3(Math.cos(angle) * 0.94, -0.36 - (i % 3) * 0.045, Math.sin(angle) * 0.94).normalize();
    dummy.position.copy(crown).addScaledVector(direction, 3.1);
    dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
    dummy.updateMatrix();
    leaves.setMatrixAt(i, dummy.matrix);
  }
  leaves.instanceMatrix.needsUpdate = true;
  leaves.castShadow = true;
  group.add(leaves);

  const coconutGeo = new THREE.SphereGeometry(0.32, 8, 6);
  const coconuts = new THREE.InstancedMesh(coconutGeo, makeMaterial(0x604329, 0.9), 3);
  for (let i = 0; i < 3; i += 1) {
    dummy.position.set(Math.cos(i * 2.1) * 0.48, 9.85, Math.sin(i * 2.1) * 0.48);
    dummy.scale.setScalar(1);
    dummy.quaternion.identity();
    dummy.updateMatrix();
    coconuts.setMatrixAt(i, dummy.matrix);
  }
  coconuts.instanceMatrix.needsUpdate = true;
  group.add(coconuts);
}

function addBroadleaf(parent: THREE.Object3D, x: number, z: number, scale: number, seed: number, flowering = false) {
  const rand = seeded(seed);
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.scale.setScalar(scale);
  parent.add(group);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.68, 7.6, 8), makeMaterial(0x62452f, 1));
  trunk.position.y = 3.8;
  trunk.castShadow = true;
  group.add(trunk);

  const canopy = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 14, 12),
    makeMaterial(0xffffff, 0.98),
    7
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 7; i += 1) {
    dummy.position.set((rand() - 0.5) * 4.4, 7.6 + rand() * 2.4, (rand() - 0.5) * 4.4);
    const size = 2.7 + rand() * 1.8;
    dummy.scale.set(size, size * (0.72 + rand() * 0.35), size);
    dummy.updateMatrix();
    canopy.setMatrixAt(i, dummy.matrix);
    const leafTint = new THREE.Color().setHSL(
      0.27 + rand() * 0.045,
      0.28 + rand() * 0.16,
      flowering ? 0.24 + rand() * 0.08 : 0.2 + rand() * 0.09
    );
    canopy.setColorAt(i, leafTint);
  }
  canopy.instanceMatrix.needsUpdate = true;
  if (canopy.instanceColor) canopy.instanceColor.needsUpdate = true;
  canopy.castShadow = true;
  group.add(canopy);

  if (flowering) {
    const flowers = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 5), makeMaterial(0xc77d59, 0.9), 12);
    for (let i = 0; i < 12; i += 1) {
      dummy.position.set((rand() - 0.5) * 7, 7.6 + rand() * 3.5, (rand() - 0.5) * 7);
      dummy.scale.setScalar(0.32 + rand() * 0.15);
      dummy.updateMatrix();
      flowers.setMatrixAt(i, dummy.matrix);
    }
    flowers.instanceMatrix.needsUpdate = true;
    group.add(flowers);
  }
}

function addPine(parent: THREE.Object3D, x: number, z: number, scale: number) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.scale.setScalar(scale);
  parent.add(group);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.45, 8, 7), makeMaterial(0x62452f, 1));
  trunk.position.y = 4;
  group.add(trunk);
  const tiers = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 8), makeMaterial(0x315f42, 0.95), 4);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 4; i += 1) {
    const radius = 3.7 - i * 0.5;
    dummy.position.set(0, 4.2 + i * 1.55, 0);
    dummy.scale.set(radius, 5.5, radius);
    dummy.updateMatrix();
    tiers.setMatrixAt(i, dummy.matrix);
  }
  tiers.instanceMatrix.needsUpdate = true;
  tiers.castShadow = true;
  group.add(tiers);
}

function createTrees(scene: THREE.Scene) {
  const rand = seeded(40291);
  // Wind-shaped palms frame the terminal approach, with a separate broadleaf belt inland.
  for (let i = 0; i < 17; i += 1) {
    const z = -610 + i * 76;
    addPalm(scene, 420 + (rand() - 0.5) * 16, z, 0.8 + rand() * 0.34, rand() * 6);
    addBroadleaf(scene, -430 + (rand() - 0.5) * 22, z + 18, 0.75 + rand() * 0.4, 100 + i, i % 5 === 0);
  }
  for (let i = 0; i < 12; i += 1) {
    const z = -230 + i * 42;
    addPalm(scene, 372 + (rand() - 0.5) * 10, z, 0.75 + rand() * 0.3, rand() * 6);
  }
  // A mixed tropical edge around the town: royal palms, broadleaf shade trees and pines.
  for (let i = 0; i < 42; i += 1) {
    const x = 480 + rand() * 270;
    const z = -720 + rand() * 1440;
    const scale = 0.55 + rand() * 0.62;
    const type = Math.floor(rand() * 4);
    if (type === 0) addPalm(scene, x, z, scale, rand() * 6);
    else if (type === 1) addBroadleaf(scene, x, z, scale, i + 400, i % 7 === 0);
    else if (type === 2) addPine(scene, x, z, scale);
    else addBroadleaf(scene, x, z, scale * 0.92, i + 800, true);
  }
  for (let i = 0; i < 21; i += 1) {
    const x = -760 + rand() * 240;
    const z = -760 + rand() * 1520;
    if (Math.abs(x) < 110) continue;
    if (i % 3 === 0) addPine(scene, x, z, 0.65 + rand() * 0.4);
    else addBroadleaf(scene, x, z, 0.66 + rand() * 0.42, i + 900);
  }
}

function createGrassTufts(scene: THREE.Scene, groundHeight: (x: number, z: number) => number) {
  const blade = new THREE.BufferGeometry();
  blade.setAttribute("position", new THREE.Float32BufferAttribute([
    0, 0, 0, -0.18, 0.04, 0, -0.04, 0.8, 0,
    0, 0, 0, 0.16, 0.03, 0, 0.05, 0.76, 0,
    0, 0, 0, 0, 0.03, 0.18, 0, 0.7, 0.02
  ], 3));
  blade.setIndex([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  blade.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1,
    side: THREE.DoubleSide,
    vertexColors: false
  });
  const count = 8500;
  const mesh = new THREE.InstancedMesh(blade, material, count);
  const random = seeded(7721);
  const dummy = new THREE.Object3D();
  let placed = 0;
  while (placed < count) {
    const x = -850 + random() * 1700;
    const z = -930 + random() * 1860;
    const runwayZone = Math.abs(x) < 65 && Math.abs(z) < 780;
    const taxiZone = Math.abs(x - 78) < 34 && Math.abs(z) < 650;
    const apronZone = x > 80 && x < 410 && Math.abs(z) < 190;
    const cityZone = x > 470 && x < 780 && Math.abs(z) < 750;
    if (runwayZone || taxiZone || apronZone || cityZone) continue;
    dummy.position.set(x, groundHeight(x, z) + 0.1, z);
    const scale = 0.55 + random() * 0.95;
    dummy.scale.set(scale, scale, scale);
    dummy.rotation.set(0, random() * Math.PI * 2, (random() - 0.5) * 0.12);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);
    const bladeColor = new THREE.Color().setHSL(0.22 + random() * 0.055, 0.34 + random() * 0.18, 0.28 + random() * 0.18);
    mesh.setColorAt(placed, bladeColor);
    placed += 1;
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

function createCity(scene: THREE.Scene) {
  const roadMat = makeMaterial(0x30383b, 0.95);
  const lineMat = makeMaterial(0xe3dfc6, 0.9);
  const cityRand = seeded(91743);
  for (let row = 0; row < 6; row += 1) {
    const z = -610 + row * 210;
    const road = addBox(scene, [330, 0.22, 13], [615, 0.12, z], roadMat, { cast: false });
    road.receiveShadow = true;
    for (let d = -145; d <= 145; d += 38) {
      addBox(scene, [15, 0.04, 0.7], [615 + d, 0.26, z], lineMat, { cast: false, receive: false });
    }
  }
  for (let col = 0; col < 4; col += 1) {
    const x = 500 + col * 78;
    addBox(scene, [12, 0.22, 1280], [x, 0.12, 0], roadMat, { cast: false });
    for (let z = -620; z < 620; z += 36) {
      addBox(scene, [0.7, 0.04, 14], [x, 0.26, z], lineMat, { cast: false, receive: false });
    }
  }
  const colors = [0xc5b8a0, 0xd2c6ad, 0xb3a88e, 0x9ba6a2, 0xd1b995, 0x8b9c9b, 0xc2c0b3];
  for (let i = 0; i < 46; i += 1) {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const x = 518 + col * 77 + (cityRand() - 0.5) * 28;
    const z = -555 + row * 190 + (cityRand() - 0.5) * 46;
    const width = 24 + cityRand() * 27;
    const depth = 24 + cityRand() * 34;
    const height = 8 + cityRand() * (i % 8 === 0 ? 52 : 24);
    makeBuilding(scene, x, z, width, depth, height, colors[Math.floor(cityRand() * colors.length)], i + 101, true);
  }
  // A low-rise waterfront strip gives the distant skyline a natural, uneven profile.
  for (let i = 0; i < 14; i += 1) {
    const x = 445 + i * 21;
    const z = 820 + (cityRand() - 0.5) * 80;
    makeBuilding(scene, x, z, 18 + cityRand() * 12, 20 + cityRand() * 18, 5 + cityRand() * 9, colors[i % colors.length], i + 900, true);
  }
}

function createTerminal(scene: THREE.Scene) {
  const concrete = makeMaterial(0x9ba3a2, 0.85);
  const wall = makeMaterial(0xb7c3c2, 0.55);
  const glass = makeMaterial(0x4d7785, 0.2, 0.28);
  const roof = makeMaterial(0x39464b, 0.68, 0.15);
  const trim = makeMaterial(0x75878a, 0.45, 0.18);

  // Main terminal concourse.
  addBox(scene, [116, 21, 176], [293, 10.5, 0], wall);
  addBox(scene, [124, 2.3, 184], [293, 21.5, 0], roof);
  addBox(scene, [2.8, 15.5, 178], [233.5, 11.1, 0], glass, { cast: false });
  addBox(scene, [2.8, 15.5, 178], [352.5, 11.1, 0], glass, { cast: false });
  addBox(scene, [112, 2.6, 2], [293, 20, -88], trim);
  addBox(scene, [112, 2.6, 2], [293, 20, 88], trim);
  for (let i = 0; i < 18; i += 1) {
    const z = -82 + i * 9.5;
    addBox(scene, [0.8, 14.5, 6.9], [232.0, 10.4, z], trim, { cast: false });
    addBox(scene, [0.8, 14.5, 6.9], [354.0, 10.4, z], trim, { cast: false });
    addBox(scene, [0.12, 13, 6.4], [231.45, 10.4, z], glass, { cast: false });
  }
  // Landside forecourt, covered curb and entrance canopy.
  addBox(scene, [118, 0.4, 36], [293, 0.45, 116], concrete, { cast: false });
  addBox(scene, [118, 2.2, 18], [293, 11.8, 103], roof);
  for (let i = 0; i < 10; i += 1) {
    addBox(scene, [1.2, 10, 1.2], [238 + i * 12.2, 5.2, 110], trim);
  }
  const signTex = makeTextTexture("NORMAN MANLEY  •  KINGSTON", 1024, 180, "#e9f0ec");
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(78, 13), new THREE.MeshBasicMaterial({ map: signTex, transparent: true, side: THREE.DoubleSide }));
  sign.position.set(293, 17, -90.8);
  scene.add(sign);

  // Air traffic control tower with glazed observation cab.
  const towerX = 226;
  const towerZ = -118;
  addBox(scene, [17, 39, 17], [towerX, 19.5, towerZ], makeMaterial(0x98a5a3, 0.75));
  addBox(scene, [27, 11, 27], [towerX, 42, towerZ], makeMaterial(0x253d47, 0.25, 0.18));
  addBox(scene, [29, 1.4, 29], [towerX, 48, towerZ], roof);
  for (let i = -1; i <= 1; i += 1) {
    addBox(scene, [0.16, 7.2, 8], [towerX + i * 7.4, 42, towerZ - 13.7], glass, { cast: false });
    addBox(scene, [8, 7.2, 0.16], [towerX - 13.7, 42, towerZ + i * 7.4], glass, { cast: false });
    addBox(scene, [8, 7.2, 0.16], [towerX + 13.7, 42, towerZ + i * 7.4], glass, { cast: false });
  }
  addBox(scene, [3, 2, 3], [towerX, 50, towerZ], makeMaterial(0xe4e5d7, 0.5), { cast: false });
  const beacon = new THREE.PointLight(0xff3932, 22, 150, 2);
  beacon.position.set(towerX, 52, towerZ);
  scene.add(beacon);

  // Cargo and maintenance buildings around the southern apron.
  makeBuilding(scene, 306, 222, 95, 20, 13, 0x9aa8a4, 20, false);
  makeBuilding(scene, 395, 228, 72, 24, 10, 0x899b9b, 21, false);
  makeBuilding(scene, 390, -225, 90, 28, 12, 0xa4aaa4, 22, false);
  addBox(scene, [18, 1.2, 3], [260, 0.8, 186], makeMaterial(0xeee9d4, 0.8), { cast: false });
  addBox(scene, [18, 1.2, 3], [260, 0.8, -186], makeMaterial(0xeee9d4, 0.8), { cast: false });
}

function createJetBridge(scene: THREE.Scene): THREE.Group {
  const bridge = new THREE.Group();
  bridge.position.set(255, 5.2, -1);
  bridge.rotation.y = Math.PI / 2; // Parked parallel to the terminal until the pilot requests it.
  const shell = makeMaterial(0xb7c1c0, 0.48, 0.08);
  const roof = makeMaterial(0x66767a, 0.55, 0.12);
  const glass = makeMaterial(0x456a76, 0.25, 0.2);
  const dark = makeMaterial(0x303a3e, 0.8);
  addBox(bridge, [48, 3.8, 5.4], [-25, 0, 0], shell);
  addBox(bridge, [49, 0.45, 5.7], [-25, 2.0, 0], roof);
  addBox(bridge, [17, 4.3, 6.3], [-52, -0.05, 0], shell);
  addBox(bridge, [16, 0.3, 6.4], [-52, 2.2, 0], roof);
  addBox(bridge, [44, 2.2, 0.16], [-25, 0.3, -2.75], glass, { cast: false });
  addBox(bridge, [44, 2.2, 0.16], [-25, 0.3, 2.75], glass, { cast: false });
  addBox(bridge, [5.5, 5.6, 7.3], [-60.5, -0.1, 0], shell);
  addBox(bridge, [4.3, 3.2, 0.18], [-60.5, 0.15, -3.72], glass, { cast: false });
  addBox(bridge, [4.3, 3.2, 0.18], [-60.5, 0.15, 3.72], glass, { cast: false });
  // The support wheels and terminal hinge remain fixed to the bridge assembly.
  addBox(bridge, [2.2, 3.2, 2.2], [-31, -3.1, 0], dark);
  const wheelMat = makeMaterial(0x1c2327, 0.9);
  for (const side of [-1, 1]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.55, 12), wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(-31, -4.8, side * 1.55);
    bridge.add(wheel);
  }
  scene.add(bridge);
  return bridge;
}

function createAirportGround(scene: THREE.Scene, grassTexture: THREE.Texture, asphaltTexture: THREE.Texture) {
  const surfaceDetail = makeSurfaceDetailTexture();
  surfaceDetail.repeat.copy(asphaltTexture.repeat);
  const asphalt = new THREE.MeshStandardMaterial({
    map: asphaltTexture, roughnessMap: surfaceDetail, bumpMap: surfaceDetail,
    bumpScale: 0.012, roughness: 0.96, metalness: 0.008
  });
  const concrete = new THREE.MeshStandardMaterial({
    color: 0x858b88, roughness: 0.97, roughnessMap: surfaceDetail,
    bumpMap: surfaceDetail, bumpScale: 0.008
  });
  const runway = addBox(scene, [54, 0.34, 1450], [0, 0.08, 0], asphalt, { cast: false });
  runway.receiveShadow = true;
  // Layer subtle rubber deposits into the touchdown zones at both runway ends.
  const rubberTexture = makeRubberMarkTexture();
  const rubberMaterial = new THREE.MeshBasicMaterial({
    map: rubberTexture, transparent: true, opacity: 0.24, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide
  });
  for (const end of [-1, 1]) {
    for (const offset of [-4.6, 4.6]) {
      const mark = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 108), rubberMaterial.clone());
      mark.rotation.x = -Math.PI / 2;
      mark.position.set(offset, 0.257, end * 360);
      scene.add(mark);
    }
  }
  addBox(scene, [74, 0.18, 1470], [0, -0.03, 0], makeMaterial(0x5d6362, 1), { cast: false });
  const white = makeMaterial(0xe8e9df, 0.9);
  const yellow = makeMaterial(0xe0b83e, 0.92);
  const black = makeMaterial(0x242b2c, 1);
  for (let z = -645; z <= 645; z += 48) {
    addBox(scene, [1.15, 0.055, 23], [0, 0.28, z], white, { cast: false });
  }
  // Threshold "piano keys" and runway edge stripes.
  for (const end of [-1, 1]) {
    const z = end * 642;
    addBox(scene, [2, 0.07, 44], [-23, 0.29, z], white, { cast: false });
    addBox(scene, [2, 0.07, 44], [23, 0.29, z], white, { cast: false });
    for (let i = 0; i < 8; i += 1) {
      const x = -16.8 + i * 4.8;
      addBox(scene, [2.4, 0.06, 34], [x, 0.3, z - end * 38], white, { cast: false });
    }
    const num = end < 0 ? "12" : "30";
    const texture = makeTextTexture(num, 256, 256);
    const numberMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide })
    );
    numberMesh.rotation.x = -Math.PI / 2;
    numberMesh.position.set(0, 0.31, z - end * 92);
    scene.add(numberMesh);
  }
  for (const x of [-26, 26]) {
    addBox(scene, [0.55, 0.05, 1360], [x, 0.27, 0], white, { cast: false });
  }
  // Parallel taxiway and three lead-off connectors.
  addBox(scene, [25, 0.3, 1110], [78, 0.12, 0], asphalt, { cast: false });
  addBox(scene, [0.65, 0.05, 1080], [78, 0.3, 0], yellow, { cast: false });
  addBox(scene, [0.65, 0.05, 1080], [66.5, 0.3, 0], white, { cast: false });
  addBox(scene, [0.65, 0.05, 1080], [89.5, 0.3, 0], white, { cast: false });
  for (const z of [-330, -70, 210]) {
    addRoadLine(scene, [
      new THREE.Vector3(25, 0.3, z),
      new THREE.Vector3(42, 0.3, z),
      new THREE.Vector3(58, 0.3, z),
      new THREE.Vector3(78, 0.3, z)
    ], 0xe6c64b, 0.55);
    addBox(scene, [25, 0.22, 20], [65, 0.12, z], asphalt, { cast: false });
  }
  // Apron and apron markings.
  addBox(scene, [255, 0.36, 360], [206, 0.15, 0], concrete, { cast: false });
  const apronEdge = makeMaterial(0x565f61, 0.98);
  addBox(scene, [5, 0.16, 360], [77, 0.12, 0], apronEdge, { cast: false });
  for (let gate = 0; gate < 3; gate += 1) {
    const z = -115 + gate * 115;
    addBox(scene, [72, 0.06, 0.8], [199, 0.38, z + 26], yellow, { cast: false });
    addBox(scene, [0.8, 0.06, 52], [166, 0.38, z], yellow, { cast: false });
    addBox(scene, [0.8, 0.06, 28], [232, 0.38, z], white, { cast: false });
    addBox(scene, [36, 0.05, 0.6], [192, 0.39, z], white, { cast: false });
  }
  // Apron shoulder and apron service roads.
  addBox(scene, [38, 0.22, 348], [346, 0.1, 0], makeMaterial(0x6d7471, 0.97), { cast: false });
  addBox(scene, [360, 0.2, 15], [210, 0.1, 208], asphalt, { cast: false });
  addBox(scene, [360, 0.2, 15], [210, 0.1, -208], asphalt, { cast: false });

  // Edge lights use small emissive housings; blue taxiway lights contrast with warm runway lamps.
  const blueLight = new THREE.MeshStandardMaterial({ color: 0x77c6e8, emissive: 0x1b709b, emissiveIntensity: 2.2 });
  const warmLight = new THREE.MeshStandardMaterial({ color: 0xffe2a6, emissive: 0xffb84e, emissiveIntensity: 2.4 });
  for (let z = -650; z <= 650; z += 48) {
    for (const x of [-29, 29]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), warmLight);
      lamp.position.set(x, 0.6, z);
      scene.add(lamp);
    }
  }
  for (let z = -520; z <= 520; z += 42) {
    const lampA = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), blueLight);
    const lampB = lampA.clone();
    lampA.position.set(63, 0.55, z);
    lampB.position.set(93, 0.55, z);
    scene.add(lampA, lampB);
  }
}

function createAirportFurniture(scene: THREE.Scene) {
  const pole = makeMaterial(0x4b5658, 0.55, 0.36);
  const glow = new THREE.MeshStandardMaterial({ color: 0xffe4af, emissive: 0xffd08a, emissiveIntensity: 2.8 });
  for (const z of [-155, -65, 65, 155]) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.5, 23, 8), pole);
    mast.position.set(132, 11.5, z);
    mast.castShadow = true;
    scene.add(mast);
    const arm = addBox(scene, [17, 0.55, 0.65], [140, 23, z], pole);
    arm.rotation.z = -0.05;
    for (let i = 0; i < 4; i += 1) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.55, 1.3), glow);
      lamp.position.set(134 + i * 3.5, 22.4, z);
      scene.add(lamp);
    }
  }
  // Taxiway direction boards.
  const board = makeMaterial(0x173d32, 0.65);
  const signText = makeTextTexture("A  →", 256, 128, "#f6d85b");
  for (const z of [-280, 55, 310]) {
    addBox(scene, [5.8, 2.2, 0.55], [92, 1.7, z], board);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 1.4), new THREE.MeshBasicMaterial({ map: signText, transparent: true, side: THREE.DoubleSide }));
    label.position.set(92, 1.75, z - 0.3);
    scene.add(label);
  }
  // Static ground support vehicles.
  const vehicleBase = makeMaterial(0x3e6e69, 0.7);
  const rubber = makeMaterial(0x1d2527, 0.94);
  const amber = makeMaterial(0xffc25c, 0.4, 0.08);
  const makeVehicle = (x: number, z: number, color: THREE.Material, scale = 1, rotation = 0) => {
    const v = new THREE.Group();
    v.position.set(x, 0.2, z);
    v.rotation.y = rotation;
    v.scale.setScalar(scale);
    addBox(v, [5.6, 2, 2.6], [0, 1.5, 0], color);
    addBox(v, [2.4, 1.4, 2.4], [-0.8, 2.9, 0], makeMaterial(0x8aa1a4, 0.22, 0.1));
    for (const wx of [-1.8, 1.8]) {
      for (const wz of [-1.2, 1.2]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.38, 10), rubber);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.65, wz);
        v.add(wheel);
      }
    }
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), amber);
    beacon.position.set(1.8, 3.7, 0);
    v.add(beacon);
    scene.add(v);
    return v;
  };
  makeVehicle(133, 107, vehicleBase, 1.0, Math.PI / 2);
  makeVehicle(148, 150, makeMaterial(0xc5b44b, 0.68), 0.82, Math.PI / 2);
  makeVehicle(330, 175, makeMaterial(0xc8c9c2, 0.68), 1.25, 0);
  makeVehicle(350, -170, makeMaterial(0xd1d5d1, 0.68), 1.2, Math.PI);
}

export function createAirportWorld(scene: THREE.Scene): AirportWorld {
  const environment = makeAirportEnvironmentMap();
  scene.background = environment;
  scene.environment = environment;
  const grassTexture = makeNoiseTexture("grass");
  grassTexture.repeat.set(44, 50);
  const asphaltTexture = makeNoiseTexture("asphalt");
  asphaltTexture.repeat.set(2.5, 24);
  const terrainTexture = makeSatelliteTerrainTexture();
  terrainTexture.repeat.set(1.8, 1.8);
  const terrainHeight = (x: number, z: number) => {
    const nx = x / 900;
    const nz = z / 1050;
    const distance = Math.sqrt(nx * nx + nz * nz);
    const coast = THREE.MathUtils.smoothstep(distance, 0.78, 1.02);
    const lowHills = Math.sin(x * 0.008) * 1.8 + Math.cos(z * 0.006) * 1.4 + Math.sin((x + z) * 0.004) * 1.1;
    return lowHills * (1 - coast) - coast * 7.5;
  };
  const waterGeometry = new THREE.PlaneGeometry(4200, 4200, 80, 80);
  const waterPositions = waterGeometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < waterPositions.count; i += 1) {
    const x = waterPositions.getX(i), y = waterPositions.getY(i);
    waterPositions.setZ(i, Math.sin(x * 0.014 + y * 0.009) * 0.1 + Math.cos(y * 0.018) * 0.055);
  }
  waterGeometry.computeVertexNormals();
  const waterMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x286b83, roughness: 0.34, metalness: 0.06,
    clearcoat: 0.38, clearcoatRoughness: 0.28,
    normalMap: makeWaterNormalTexture(), normalScale: new THREE.Vector2(0.14, 0.14),
    envMapIntensity: 0.9
  });
  const water = new THREE.Mesh(waterGeometry, waterMaterial);
  water.rotation.x = -Math.PI / 2;
  water.position.y = -5.8;
  water.receiveShadow = true;
  scene.add(water);

  const terrainGeometry = new THREE.PlaneGeometry(1800, 2100, 180, 210);
  terrainGeometry.rotateX(-Math.PI / 2);
  const pos = terrainGeometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const h = terrainHeight(pos.getX(i), pos.getZ(i));
    pos.setY(i, h);
  }
  terrainGeometry.computeVertexNormals();
  const terrainDetail = grassTexture.clone();
  terrainDetail.colorSpace = THREE.NoColorSpace;
  const terrain = new THREE.Mesh(
    terrainGeometry,
    new THREE.MeshStandardMaterial({
      map: terrainTexture, roughness: 0.99, roughnessMap: terrainDetail,
      bumpMap: terrainDetail, bumpScale: 0.025, metalness: 0
    })
  );
  terrain.receiveShadow = true;
  scene.add(terrain);

  createAirportGround(scene, grassTexture, asphaltTexture);
  createTerminal(scene);
  createAirportFurniture(scene);
  createCity(scene);
  createTrees(scene);
  createGrassTufts(scene, terrainHeight);
  const bridge = createJetBridge(scene);
  return {
    bridge,
    bridgeAngle: Math.PI / 2,
    getGroundHeight: (x: number, z: number) => {
      // Flat hard-surface elevations are used by the wheels and contact model.
      if (Math.abs(x) <= 38 && Math.abs(z) <= 738) return 0.25;
      if (Math.abs(x - 78) <= 15 && Math.abs(z) <= 565) return 0.27;
      if (x >= 24 && x <= 390 && Math.abs(z) <= 182) return 0.33;
      return terrainHeight(x, z);
    },
    update: (delta: number, deployed: boolean) => {
      const target = deployed ? 0 : Math.PI / 2;
      // The telescopic bridge rotates only after a user command.
      const alpha = 1 - Math.exp(-delta * 0.75);
      bridge.rotation.y += (target - bridge.rotation.y) * alpha;
    }
  };
}

export function addAirportParkedAircraft(scene: THREE.Scene) {
  const first = createAircraftModel(0x1c6775);
  first.position.set(185, 3.4, -112);
  first.rotation.y = Math.PI * 0.5;
  first.scale.setScalar(0.82);
  scene.add(first);

  const second = createAircraftModel(0xb9bfc2);
  second.position.set(188, 3.4, 112);
  second.rotation.y = Math.PI * 0.5;
  second.scale.setScalar(0.7);
  scene.add(second);

  const regional = createAircraftModel(0x9a6d3b);
  regional.position.set(335, 3.1, 302);
  regional.rotation.y = -Math.PI * 0.5;
  regional.scale.setScalar(0.58);
  scene.add(regional);
}
