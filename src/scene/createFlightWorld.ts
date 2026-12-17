import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Telemetry } from "../components/FlightScene";

type TelemetrySink = (telemetry: Telemetry) => void;

export type FlightWorld = {
  requestPushback: () => void;
  reset: () => void;
  dispose: () => void;
};

const UP = new THREE.Vector3(0, 1, 0);
const clock = new THREE.Clock();

function noiseTexture(base: string, speckle: string, size = 256, density = 0.12) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d")!;
  context.fillStyle = base;
  context.fillRect(0, 0, size, size);
  const count = Math.floor(size * size * density);
  for (let i = 0; i < count; i++) {
    const alpha = Math.random() * 0.16 + 0.025;
    context.fillStyle = speckle;
    context.globalAlpha = alpha;
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = Math.random() * 2.5 + 0.3;
    context.fillRect(x, y, r, r);
  }
  context.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function box(
  parent: THREE.Group | THREE.Scene,
  name: string,
  size: [number, number, number],
  position: [number, number, number],
  material: THREE.Material,
  castShadow = true,
  receiveShadow = true
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.name = name;
  mesh.position.set(...position);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

function addRoad(
  parent: THREE.Group,
  points: THREE.Vector3[],
  width: number,
  material: THREE.Material,
  y = 0.035
) {
  const curve = new THREE.CatmullRomCurve3(points);
  const segments = Math.max(32, points.length * 12);
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).multiplyScalar(width / 2);
    positions.push(point.x + side.x, y, point.z + side.z);
    positions.push(point.x - side.x, y, point.z - side.z);
    if (i < segments) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const road = new THREE.Mesh(geometry, material);
  road.receiveShadow = true;
  parent.add(road);
  return road;
}

function createTreeAssets() {
  const trunk = new THREE.CylinderGeometry(0.12, 0.18, 1.8, 7);
  const broad = new THREE.SphereGeometry(1, 7, 5);
  const pine = new THREE.ConeGeometry(0.9, 2.6, 7);
  const palmStem = new THREE.CylinderGeometry(0.08, 0.16, 3.3, 7);
  const leaf = new THREE.SphereGeometry(0.9, 6, 4);
  return { trunk, broad, pine, palmStem, leaf };
}

function addTree(
  parent: THREE.Group,
  assets: ReturnType<typeof createTreeAssets>,
  x: number,
  z: number,
  kind: "palm" | "broadleaf" | "pine",
  scale = 1
) {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);
  tree.scale.setScalar(scale);
  const bark = new THREE.MeshStandardMaterial({ color: kind === "palm" ? 0x77533a : 0x604333, roughness: 1 });
  const greenA = new THREE.MeshStandardMaterial({ color: kind === "palm" ? 0x438c58 : kind === "pine" ? 0x315f42 : 0x39734a, roughness: 0.94 });
  const greenB = new THREE.MeshStandardMaterial({ color: kind === "palm" ? 0x65a85e : kind === "pine" ? 0x47734a : 0x548b53, roughness: 0.94 });
  if (kind === "palm") {
    const stem = new THREE.Mesh(assets.palmStem, bark);
    stem.position.y = 1.65;
    stem.rotation.z = -0.06;
    stem.castShadow = true;
    tree.add(stem);
    for (let i = 0; i < 7; i++) {
      const angle = (i / 7) * Math.PI * 2;
      const frond = new THREE.Mesh(assets.leaf, i % 2 ? greenA : greenB);
      frond.scale.set(0.28, 0.1, 1.15);
      frond.position.set(Math.cos(angle) * 0.72, 3.05 - (i % 2) * 0.08, Math.sin(angle) * 0.72);
      frond.rotation.y = -angle;
      frond.rotation.z = Math.cos(angle) * 0.28 - 0.15;
      frond.castShadow = true;
      tree.add(frond);
    }
  } else {
    const stem = new THREE.Mesh(assets.trunk, bark);
    stem.position.y = 0.9;
    stem.castShadow = true;
    tree.add(stem);
    if (kind === "pine") {
      const crown = new THREE.Mesh(assets.pine, greenA);
      crown.position.y = 2.55;
      crown.castShadow = true;
      tree.add(crown);
      const crown2 = new THREE.Mesh(assets.pine, greenB);
      crown2.scale.setScalar(0.74);
      crown2.position.y = 3.35;
      crown2.castShadow = true;
      tree.add(crown2);
    } else {
      const crown = new THREE.Mesh(assets.broad, greenA);
      crown.scale.set(1.35, 1.05, 1.25);
      crown.position.y = 2.35;
      crown.castShadow = true;
      tree.add(crown);
      const crown2 = new THREE.Mesh(assets.broad, greenB);
      crown2.scale.set(0.92, 0.78, 0.9);
      crown2.position.set(0.48, 2.65, 0.12);
      crown2.castShadow = true;
      tree.add(crown2);
    }
  }
  parent.add(tree);
}

function createAircraft() {
  const aircraft = new THREE.Group();
  aircraft.name = "Player A320-class aircraft";
  const white = new THREE.MeshStandardMaterial({ color: 0xe7edf0, roughness: 0.42, metalness: 0.12 });
  const belly = new THREE.MeshStandardMaterial({ color: 0x8b9ba5, roughness: 0.62, metalness: 0.12 });
  const navy = new THREE.MeshStandardMaterial({ color: 0x18394b, roughness: 0.48, metalness: 0.16 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x142d3a, roughness: 0.2, metalness: 0.32 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x171c20, roughness: 0.95 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x87969b, metalness: 0.75, roughness: 0.28 });

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 7.5, 20, 1), white);
  fuselage.rotation.z = Math.PI / 2;
  fuselage.position.y = 1.25;
  fuselage.castShadow = true;
  aircraft.add(fuselage);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.58, 2.05, 20), white);
  nose.rotation.z = -Math.PI / 2;
  nose.position.set(4.72, 1.25, 0);
  nose.castShadow = true;
  aircraft.add(nose);
  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(0.56, 1.0, 18), belly);
  tailCone.rotation.z = Math.PI / 2;
  tailCone.position.set(-4.05, 1.25, 0);
  aircraft.add(tailCone);

  const bellyMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 6.8, 16), belly);
  bellyMesh.rotation.z = Math.PI / 2;
  bellyMesh.position.y = 0.98;
  aircraft.add(bellyMesh);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(7.1, 0.12, 1.13), navy);
  stripe.position.set(-0.05, 1.48, 0);
  aircraft.add(stripe);

  const wingShape = new THREE.Shape();
  wingShape.moveTo(1.1, -0.48);
  wingShape.lineTo(-2.8, -0.48);
  wingShape.lineTo(-3.65, -4.9);
  wingShape.lineTo(-2.1, -5.2);
  wingShape.lineTo(1.6, -0.48);
  wingShape.closePath();
  const wingGeometry = new THREE.ExtrudeGeometry(wingShape, { depth: 0.12, bevelEnabled: true, bevelSegments: 1, bevelSize: 0.04, bevelThickness: 0.035 });
  wingGeometry.rotateX(Math.PI / 2);
  const wing = new THREE.Mesh(wingGeometry, white);
  wing.position.y = 1.23;
  wing.castShadow = true;
  aircraft.add(wing);
  const oppositeWing = wing.clone();
  oppositeWing.scale.z = -1;
  aircraft.add(oppositeWing);

  const wingTip = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.78, 0.18), navy);
  wingTip.position.set(-3.2, 1.55, -4.95);
  wingTip.rotation.z = -0.18;
  aircraft.add(wingTip);
  const wingTip2 = wingTip.clone();
  wingTip2.position.z = 4.95;
  aircraft.add(wingTip2);

  const tailplane = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 3.5), white);
  tailplane.position.set(-3.35, 1.75, 0);
  tailplane.castShadow = true;
  aircraft.add(tailplane);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.1, 0.16), navy);
  fin.position.set(-3.35, 2.55, 0);
  fin.rotation.z = -0.11;
  fin.castShadow = true;
  aircraft.add(fin);
  const finMark = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.28, 0.18), white);
  finMark.position.set(-3.36, 3.25, 0);
  aircraft.add(finMark);

  for (const side of [-1, 1]) {
    const engine = new THREE.Group();
    engine.position.set(-0.3, 0.65, side * 2.15);
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 1.8, 18), white);
    nacelle.rotation.z = Math.PI / 2;
    nacelle.castShadow = true;
    engine.add(nacelle);
    const intake = new THREE.Mesh(new THREE.CircleGeometry(0.405, 18), glass);
    intake.rotation.y = Math.PI / 2;
    intake.position.x = 0.92;
    engine.add(intake);
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.32, 12), metal);
    spinner.rotation.z = -Math.PI / 2;
    spinner.position.x = 0.96;
    engine.add(spinner);
    aircraft.add(engine);

    const mainStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.8, 8), metal);
    mainStrut.position.set(-1.35, 0.66, side * 1.12);
    aircraft.add(mainStrut);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 14), rubber);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(-1.35, 0.28, side * 1.12);
    aircraft.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.215, 12), metal);
    hub.rotation.x = Math.PI / 2;
    hub.position.copy(wheel.position);
    aircraft.add(hub);
  }

  const noseGear = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.78, 8), metal);
  noseGear.position.set(3.7, 0.66, 0);
  aircraft.add(noseGear);
  const noseWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.15, 12), rubber);
  noseWheel.rotation.x = Math.PI / 2;
  noseWheel.position.set(3.76, 0.22, 0);
  aircraft.add(noseWheel);
  const noseHub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 10), metal);
  noseHub.rotation.x = Math.PI / 2;
  noseHub.position.copy(noseWheel.position);
  aircraft.add(noseHub);

  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < 14; i++) {
      const window = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 6), glass);
      window.scale.set(0.16, 0.09, 1);
      window.position.set(2.95 - i * 0.43, 1.57, side * 0.568);
      aircraft.add(window);
    }
  }
  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.24, 0.88), glass);
  cockpit.position.set(4.52, 1.66, 0);
  cockpit.rotation.z = -0.19;
  aircraft.add(cockpit);

  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3636 }));
  beacon.position.set(-3.2, 3.65, 0);
  aircraft.add(beacon);
  aircraft.scale.setScalar(0.34);
  return aircraft;
}

function addStaticAircraft(parent: THREE.Group, x: number, z: number, color: number, scale = 0.78) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.scale.setScalar(scale);
  const fuselageMat = new THREE.MeshStandardMaterial({ color: 0xe1e7e9, roughness: 0.52 });
  const accent = new THREE.MeshStandardMaterial({ color, roughness: 0.55 });
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 6.8, 16), fuselageMat);
  fuselage.rotation.z = Math.PI / 2;
  fuselage.position.y = 1.15;
  group.add(fuselage);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.52, 1.8, 16), fuselageMat);
  nose.rotation.z = -Math.PI / 2;
  nose.position.set(4.15, 1.15, 0);
  group.add(nose);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 5.6), fuselageMat);
  wing.position.set(-0.2, 1.15, 0);
  group.add(wing);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.8, 0.12), accent);
  tail.position.set(-3.25, 1.85, 0);
  group.add(tail);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.12, 1.04), accent);
  stripe.position.set(-0.2, 1.36, 0);
  group.add(stripe);
  parent.add(group);
}

export function createFlightWorld(mount: HTMLElement, onTelemetry: TelemetrySink): FlightWorld {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xa9c8d7);
  scene.fog = new THREE.Fog(0xa9c8d7, 120, 330);

  const camera = new THREE.PerspectiveCamera(48, mount.clientWidth / mount.clientHeight, 0.1, 600);
  camera.position.set(57, 39, 62);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
  renderer.setSize(mount.clientWidth, mount.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;
  mount.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(-10, 1, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.minDistance = 13;
  controls.maxDistance = 145;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.minPolarAngle = 0.12;
  controls.enablePan = true;
  controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
  controls.mouseButtons.RIGHT = THREE.MOUSE.PAN;

  const hemi = new THREE.HemisphereLight(0xd9efff, 0x526047, 2.0);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe2bd, 3.0);
  sun.position.set(-75, 105, 65);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -125;
  sun.shadow.camera.right = 125;
  sun.shadow.camera.top = 125;
  sun.shadow.camera.bottom = -125;
  sun.shadow.bias = -0.00022;
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 4;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xb8d8ed, 0.65);
  fill.position.set(75, 35, -85);
  scene.add(fill);

  const ground = new THREE.Group();
  ground.name = "Airport and coastal landscape";
  scene.add(ground);

  const grassTexture = noiseTexture("#54734a", "#d3c58c", 256, 0.2);
  grassTexture.repeat.set(36, 36);
  const grass = new THREE.MeshStandardMaterial({ map: grassTexture, color: 0xffffff, roughness: 1 });
  const shortGrassTexture = noiseTexture("#647a4b", "#b6ae72", 256, 0.24);
  shortGrassTexture.repeat.set(7, 7);
  const fieldGrass = new THREE.MeshStandardMaterial({ map: shortGrassTexture, roughness: 1 });
  const asphaltTexture = noiseTexture("#343b3e", "#a0a3a0", 256, 0.2);
  asphaltTexture.repeat.set(8, 3);
  const asphalt = new THREE.MeshStandardMaterial({ map: asphaltTexture, roughness: 0.94 });
  const taxiTexture = noiseTexture("#535a59", "#b1aaa0", 256, 0.15);
  taxiTexture.repeat.set(5, 2);
  const taxiMat = new THREE.MeshStandardMaterial({ map: taxiTexture, roughness: 0.91 });
  const concrete = new THREE.MeshStandardMaterial({ color: 0x888d8c, roughness: 0.9 });
  const whiteLine = new THREE.MeshStandardMaterial({ color: 0xe5e3d7, roughness: 0.82 });
  const yellowLine = new THREE.MeshStandardMaterial({ color: 0xe9bc48, roughness: 0.8 });
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x353b3b, roughness: 0.96 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x66767b, roughness: 0.68, metalness: 0.18 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x254a5c, roughness: 0.2, metalness: 0.45 });
  const terminalMat = new THREE.MeshStandardMaterial({ color: 0xc5c9c1, roughness: 0.77 });

  const land = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), grass);
  land.rotation.x = -Math.PI / 2;
  land.position.set(0, -0.18, 38);
  land.receiveShadow = true;
  ground.add(land);

  const vegetationField = new THREE.Mesh(new THREE.PlaneGeometry(440, 350), fieldGrass);
  vegetationField.rotation.x = -Math.PI / 2;
  vegetationField.position.set(0, -0.08, 55);
  vegetationField.receiveShadow = true;
  ground.add(vegetationField);

  // Runway: approximately 2.2 km in the prototype's 1:10 world scale.
  const runway = new THREE.Mesh(new THREE.BoxGeometry(222, 0.22, 4.5), asphalt);
  runway.position.set(0, -0.015, -25);
  runway.receiveShadow = true;
  ground.add(runway);
  const shoulderLeft = new THREE.Mesh(new THREE.BoxGeometry(224, 0.12, 0.24), concrete);
  shoulderLeft.position.set(0, 0.04, -27.36);
  ground.add(shoulderLeft);
  const shoulderRight = shoulderLeft.clone();
  shoulderRight.position.z = -22.64;
  ground.add(shoulderRight);

  // Threshold piano keys, aiming bars, centreline and runway numbers.
  for (const end of [-1, 1]) {
    const x = end * 105;
    for (let i = 0; i < 8; i++) {
      for (const side of [-1, 1]) {
        box(ground, "Runway threshold marking", [0.38, 0.025, 0.13], [x, 0.12, -25 + side * (0.42 + i * 0.43)], whiteLine, false, false);
      }
    }
    for (let i = 0; i < 5; i++) {
      box(ground, "Runway aiming point", [0.45, 0.025, 0.17], [end * (78 - i * 1.15), 0.12, -25], whiteLine, false, false);
    }
  }
  for (let x = -94; x <= 94; x += 8) {
    box(ground, "Runway centreline dash", [3.2, 0.026, 0.09], [x, 0.12, -25], whiteLine, false, false);
  }
  for (const x of [-107, -53, 0, 53, 107]) {
    for (const side of [-1, 1]) {
      const light = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.14), new THREE.MeshStandardMaterial({ color: 0xffe6a1, emissive: 0xffbd63, emissiveIntensity: 0.25 }));
      light.position.set(x, 0.16, -25 + side * 2.55);
      ground.add(light);
    }
  }

  // Parallel taxiway and three broad connectors.
  const taxiway = new THREE.Mesh(new THREE.BoxGeometry(188, 0.14, 2.15), taxiMat);
  taxiway.position.set(0, 0.015, -9.4);
  taxiway.receiveShadow = true;
  ground.add(taxiway);
  box(ground, "Taxiway centreline", [180, 0.025, 0.045], [0, 0.105, -9.4], yellowLine, false, false);
  for (const x of [-76, 0, 76]) {
    const connector = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 15.8), taxiMat);
    connector.position.set(x, 0.015, -17.2);
    ground.add(connector);
    box(ground, "Taxiway connector centreline", [0.045, 0.025, 15], [x, 0.105, -17.2], yellowLine, false, false);
  }

  // Apron apron slab and individual stand lead-in lines.
  const apron = new THREE.Mesh(new THREE.BoxGeometry(112, 0.2, 39), concrete);
  apron.position.set(-18, -0.025, 13.5);
  apron.receiveShadow = true;
  ground.add(apron);
  const apronTexture = noiseTexture("#777d79", "#c1b9a6", 256, 0.12);
  apronTexture.repeat.set(14, 5);
  apron.material = new THREE.MeshStandardMaterial({ map: apronTexture, roughness: 0.9 });
  for (let i = 0; i < 6; i++) {
    const x = -49 + i * 12;
    box(ground, "Stand lead-in centreline", [0.055, 0.025, 10], [x, 0.105, 7.2], yellowLine, false, false);
    box(ground, "Stand stop bar", [3.7, 0.025, 0.07], [x, 0.105, 2.6], whiteLine, false, false);
    const standNumber = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.025, 0.48), new THREE.MeshStandardMaterial({ color: 0x32434a }));
    standNumber.position.set(x, 0.115, 4.0);
    ground.add(standNumber);
  }

  // Terminal building with a deep roof, glazed airside facade and service wings.
  const terminal = new THREE.Group();
  terminal.position.set(-24, 0, 33);
  ground.add(terminal);
  box(terminal, "Terminal lower concourse", [64, 5.2, 12.5], [0, 2.6, 0], terminalMat);
  box(terminal, "Terminal upper concourse", [50, 3.2, 10.5], [2, 6.5, -0.4], terminalMat);
  box(terminal, "Terminal roof canopy", [68, 0.55, 14.5], [0, 8.35, 0], roofMat);
  box(terminal, "Airside glass curtain wall", [61, 3.1, 0.12], [0, 3.25, -6.31], glassMat, false, true);
  box(terminal, "Roof fascia", [68, 0.7, 0.6], [0, 8.0, -6.7], roofMat);
  for (let i = 0; i < 15; i++) {
    box(terminal, "Terminal facade mullion", [0.11, 3.05, 0.13], [-29 + i * 4.15, 3.3, -6.43], roofMat, false, false);
  }
  for (let i = 0; i < 7; i++) {
    box(terminal, "Terminal facade floor band", [8.4, 0.12, 0.18], [-25 + i * 8.3, 1.2, -6.43], whiteLine, false, false);
  }
  for (let i = 0; i < 5; i++) {
    box(terminal, "Terminal upper windows", [7.1, 1.5, 0.12], [-21 + i * 10, 6.35, -5.75], glassMat, false, false);
  }
  box(terminal, "Terminal check-in wing", [18, 4.8, 13], [-25, 2.4, 4.8], terminalMat);
  box(terminal, "Terminal roof service block", [12, 1.8, 8], [20, 5.7, 1], roofMat);

  // Gate canopy and passenger bridge. It remains attached until the pilot asks for pushback.
  const bridge = new THREE.Group();
  bridge.name = "Stand 01 passenger jet bridge";
  bridge.position.set(-31.5, 0, 21.0);
  ground.add(bridge);
  box(bridge, "Jet bridge fixed corridor", [2.7, 2.5, 7.8], [0, 3.0, 0.5], glassMat);
  box(bridge, "Jet bridge terminal collar", [3.5, 2.9, 1.2], [0, 3.0, 4.4], roofMat);
  box(bridge, "Jet bridge telescopic section", [2.3, 2.3, 2.5], [0, 3.0, -4.3], terminalMat);
  box(bridge, "Jet bridge cabin", [2.7, 2.45, 1.7], [0, 3.0, -5.7], glassMat);
  box(bridge, "Jet bridge support tower", [0.65, 2.5, 0.65], [0, 1.3, -1.0], roofMat);
  const bridgeWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 12), new THREE.MeshStandardMaterial({ color: 0x1d272a, roughness: 0.9 }));
  bridgeWheel.rotation.x = Math.PI / 2;
  bridgeWheel.position.set(0, 0.3, -1);
  bridge.add(bridgeWheel);

  // Apron ground-service details: baggage carts, GPU and fuel truck.
  function serviceVehicle(x: number, z: number, color: number, length = 2.4) {
    const vehicle = new THREE.Group();
    vehicle.position.set(x, 0, z);
    const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.72 });
    box(vehicle, "Service vehicle chassis", [length, 0.72, 1.0], [0, 0.65, 0], bodyMat);
    box(vehicle, "Service vehicle cab", [0.9, 0.78, 0.95], [length * 0.25, 1.28, 0], new THREE.MeshStandardMaterial({ color: 0xb9d1d3, roughness: 0.3, metalness: 0.1 }));
    for (const wx of [-length * 0.3, length * 0.3]) {
      for (const wz of [-0.48, 0.48]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.15, 10), new THREE.MeshStandardMaterial({ color: 0x161b1e, roughness: 1 }));
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(wx, 0.27, wz);
        vehicle.add(wheel);
      }
    }
    ground.add(vehicle);
  }
  serviceVehicle(-41, 8.0, 0xe0bd44);
  serviceVehicle(-18, 4.5, 0x3b8190, 2.1);
  serviceVehicle(-2, 10.8, 0xd9e0dd, 3.0);

  // Two parked aircraft create a lived-in apron, but are not controllable traffic.
  addStaticAircraft(ground, -4, 17.0, 0x437b91, 0.69);
  addStaticAircraft(ground, 26, 17.0, 0x967443, 0.62);

  // Airport control tower, hangars, fuel farm and operations buildings.
  const tower = new THREE.Group();
  tower.position.set(22, 0, 31);
  ground.add(tower);
  box(tower, "ATC tower shaft", [3.8, 17, 4], [0, 8.5, 0], terminalMat);
  box(tower, "ATC control room", [6.2, 3.2, 6.1], [0, 18.1, 0], glassMat);
  box(tower, "ATC roof", [6.8, 0.45, 6.7], [0, 19.9, 0], roofMat);
  box(tower, "ATC balcony", [7.3, 0.25, 6.9], [0, 16.2, 0], roofMat);
  for (let i = 0; i < 3; i++) {
    box(tower, "Tower window mullion", [0.12, 2.7, 0.15], [-1.8 + i * 1.8, 18.1, -3.06], whiteLine, false, false);
  }

  for (let i = 0; i < 3; i++) {
    const x = 46 + i * 12;
    box(ground, "Airport hangar", [10, 6, 15], [x, 3, 26], terminalMat);
    box(ground, "Hangar roof", [10.8, 0.5, 16], [x, 6.2, 26], roofMat);
    box(ground, "Hangar door", [0.12, 4.8, 10], [x - 5.08, 2.6, 26], glassMat);
  }
  box(ground, "Airport operations building", [15, 4.2, 9], [43, 2.1, 4], terminalMat);
  box(ground, "Operations rooftop", [16, 0.4, 10], [43, 4.4, 4], roofMat);

  // Perimeter service road and access road to the town.
  addRoad(ground, [
    new THREE.Vector3(-120, 0, 48), new THREE.Vector3(-80, 0, 49),
    new THREE.Vector3(-30, 0, 49), new THREE.Vector3(32, 0, 49),
    new THREE.Vector3(88, 0, 48), new THREE.Vector3(122, 0, 45)
  ], 3.5, roadMat);
  addRoad(ground, [
    new THREE.Vector3(60, 0, 48), new THREE.Vector3(67, 0, 60),
    new THREE.Vector3(72, 0, 75), new THREE.Vector3(70, 0, 100),
    new THREE.Vector3(64, 0, 128)
  ], 5.0, roadMat);
  addRoad(ground, [
    new THREE.Vector3(-95, 0, 48), new THREE.Vector3(-105, 0, 64),
    new THREE.Vector3(-112, 0, 82), new THREE.Vector3(-110, 0, 110)
  ], 4.0, roadMat);

  // The surrounding town: mixed low-rise blocks, warehouses and houses.
  const buildingPalette = [0xc3b6a0, 0xd3c9b5, 0x9ba9a4, 0xb7b6a6, 0xd1c7b2, 0xa2a49a];
  const roofPalette = [0x74685d, 0x8b6651, 0x59676a, 0x9c8d79];
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 10; col++) {
      const x = -132 + col * 21 + (row % 2) * 4;
      const z = 62 + row * 13.5;
      if ((x > -65 && x < 35 && z < 84) || (x > 48 && x < 86 && z < 95)) continue;
      const height = 2.8 + ((row * 11 + col * 7) % 5) * 0.75;
      const width = 7.5 + ((row + col) % 3) * 2.1;
      const depth = 6.5 + ((row * 3 + col) % 3) * 1.7;
      const body = new THREE.MeshStandardMaterial({ color: buildingPalette[(row * 7 + col) % buildingPalette.length], roughness: 0.9 });
      const roof = new THREE.MeshStandardMaterial({ color: roofPalette[(row + col * 2) % roofPalette.length], roughness: 0.9 });
      box(ground, "Town low-rise building", [width, height, depth], [x, height / 2, z], body);
      box(ground, "Town building roof", [width + 0.4, 0.35, depth + 0.4], [x, height + 0.12, z], roof);
      for (let floor = 0; floor < 1; floor++) {
        for (let w = 0; w < 2; w++) {
          box(ground, "Town building window", [0.75, 0.55, 0.05], [x - width * 0.22 + w * width * 0.44, 0.8 + floor * 1.25, z - depth / 2 - 0.035], glassMat, false, false);
        }
      }
    }
  }

  // Narrow neighbourhood streets between the building blocks.
  for (let row = 0; row < 6; row++) {
    const z = 68 + row * 13.5;
    addRoad(ground, [new THREE.Vector3(-140, 0, z), new THREE.Vector3(-70, 0, z + 0.3), new THREE.Vector3(0, 0, z), new THREE.Vector3(70, 0, z + 0.2), new THREE.Vector3(135, 0, z)], 1.5, roadMat);
  }
  for (let col = 0; col < 12; col++) {
    const x = -132 + col * 22;
    addRoad(ground, [new THREE.Vector3(x, 0, 60), new THREE.Vector3(x + 0.2, 0, 100), new THREE.Vector3(x, 0, 150)], 1.25, roadMat);
  }

  // Tropical vegetation belts, different species and spacing rather than one repeated tree.
  const treeAssets = createTreeAssets();
  for (let i = 0; i < 32; i++) {
    const x = -150 + (i * 37 % 300);
    const z = 57 + (i * 19 % 96);
    if (Math.abs(x) < 67 && z < 82) continue;
    const kind = i % 5 === 0 ? "palm" : i % 4 === 0 ? "pine" : "broadleaf";
    addTree(ground, treeAssets, x, z, kind, 0.72 + (i % 4) * 0.12);
  }
  for (let i = 0; i < 12; i++) {
    const x = -125 + i * 10.5;
    addTree(ground, treeAssets, x, 51 + Math.sin(i * 0.8) * 1.8, i % 3 === 0 ? "palm" : "broadleaf", 0.8 + (i % 3) * 0.12);
  }
  for (let i = 0; i < 9; i++) {
    const x = 78 + Math.sin(i * 1.1) * 18;
    const z = 15 + i * 7.2;
    addTree(ground, treeAssets, x, z, i % 2 ? "palm" : "broadleaf", 0.78 + (i % 4) * 0.1);
  }

  // Low green ridges on the far horizon keep the island-like setting grounded.
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x557b55, roughness: 1 });
  for (let i = 0; i < 11; i++) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), hillMat);
    hill.scale.set(16 + (i % 4) * 7, 8 + (i % 3) * 3, 13 + (i % 5) * 3);
    hill.position.set(-165 + i * 32, 2.3, 160 + Math.sin(i * 0.7) * 8);
    hill.receiveShadow = true;
    ground.add(hill);
  }

  const aircraft = createAircraft();
  aircraft.position.set(-30, 0.04, 13.5);
  scene.add(aircraft);

  const state = {
    throttle: 0,
    speed: 0,
    altitude: 0,
    verticalSpeed: 0,
    pitch: 0,
    roll: 0,
    yaw: 0,
    pushback: "idle" as "idle" | "bridge" | "aircraft" | "complete",
    pushbackTime: 0,
    active: false,
    airborne: false,
    keys: new Set<string>(),
    startPosition: new THREE.Vector3(-30, 0.04, 13.5),
    lastTelemetry: 0
  };

  const pushbackStart = new THREE.Vector3(-30, 0.04, 13.5);
  let disposed = false;
  let frameId = 0;

  function requestPushback() {
    if (state.pushback !== "idle" || state.active || state.airborne) return;
    state.pushback = "bridge";
    state.pushbackTime = 0;
    state.active = true;
    state.throttle = 0;
    state.speed = 0;
  }

  function reset() {
    state.throttle = 0;
    state.speed = 0;
    state.altitude = 0;
    state.verticalSpeed = 0;
    state.pitch = 0;
    state.roll = 0;
    state.yaw = 0;
    state.pushback = "idle";
    state.pushbackTime = 0;
    state.active = false;
    state.airborne = false;
    state.keys.clear();
    aircraft.position.copy(pushbackStart);
    aircraft.rotation.set(0, 0, 0);
    bridge.position.set(-31.5, 0, 21);
    bridge.visible = true;
    onTelemetry({ speedKnots: 0, altitudeFeet: 0, heading: 90, throttle: 0, verticalSpeedFpm: 0, status: "PARKED" });
  }

  function onKeyDown(event: KeyboardEvent) {
    const key = event.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
    state.keys.add(key);
  }
  function onKeyUp(event: KeyboardEvent) {
    state.keys.delete(event.key.toLowerCase());
  }
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  const onBlur = () => state.keys.clear();
  window.addEventListener("blur", onBlur);

  function updatePushback(delta: number) {
    if (state.pushback === "idle" || state.pushback === "complete") return;
    state.pushbackTime += delta;
    if (state.pushback === "bridge") {
      const t = Math.min(state.pushbackTime / 2.2, 1);
      bridge.position.z = 21 + t * 7.5;
      if (t >= 1) {
        state.pushback = "aircraft";
        state.pushbackTime = 0;
      }
    } else if (state.pushback === "aircraft") {
      const t = Math.min(state.pushbackTime / 3.5, 1);
      aircraft.position.x = pushbackStart.x - t * 2.4;
      aircraft.position.z = pushbackStart.z - t * 3.2;
      if (t >= 1) {
        state.pushback = "complete";
        state.active = true;
      }
    }
  }

  function updateFlight(delta: number) {
    if (state.pushback !== "complete") return;

    const keys = state.keys;
    if (keys.has("w")) state.throttle = Math.min(1, state.throttle + delta * 0.24);
    if (keys.has("s")) state.throttle = Math.max(0, state.throttle - delta * 0.3);
    if (keys.has("arrowup")) state.pitch = THREE.MathUtils.damp(state.pitch, 0.18, 1.8, delta);
    else if (keys.has("arrowdown")) state.pitch = THREE.MathUtils.damp(state.pitch, -0.09, 1.8, delta);
    else state.pitch = THREE.MathUtils.damp(state.pitch, 0, 0.75, delta);

    if (keys.has("arrowleft")) state.roll = THREE.MathUtils.damp(state.roll, 0.48, 2.5, delta);
    else if (keys.has("arrowright")) state.roll = THREE.MathUtils.damp(state.roll, -0.48, 2.5, delta);
    else state.roll = THREE.MathUtils.damp(state.roll, 0, 1.6, delta);

    const steering = (keys.has("a") ? 1 : 0) - (keys.has("d") ? 1 : 0);
    if (!state.airborne) {
      state.yaw += steering * delta * Math.min(0.7, 0.12 + state.speed / 120);
    } else {
      state.yaw += Math.sin(state.roll) * delta * Math.min(0.5, state.speed / 180);
    }

    if (keys.has(" ")) {
      state.speed = Math.max(0, state.speed - delta * (state.airborne ? 2.5 : 24));
    } else if (state.throttle > 0.01) {
      state.speed = Math.min(165, state.speed + state.throttle * 5.2 * delta);
    } else {
      state.speed = Math.max(0, state.speed - delta * (state.airborne ? 0.45 : 2.0));
    }

    if (!state.airborne && state.speed > 125 && state.pitch > 0.06) {
      state.airborne = true;
    }

    if (state.airborne) {
      const lift = Math.max(0, (state.speed - 75) / 90) * Math.max(0, state.pitch) * 15;
      state.verticalSpeed += (lift - 1.8) * delta;
      state.verticalSpeed = THREE.MathUtils.clamp(state.verticalSpeed, -6, 9);
      state.altitude = Math.max(0, state.altitude + state.verticalSpeed * delta);
      if (state.altitude <= 0 && state.verticalSpeed < 0) {
        state.airborne = false;
        state.verticalSpeed = 0;
      }
    } else {
      state.altitude = 0;
      state.verticalSpeed = 0;
    }

    const distance = state.speed * 0.05144 * delta;
    aircraft.position.x += Math.cos(state.yaw) * distance;
    aircraft.position.z += Math.sin(state.yaw) * distance;
    aircraft.position.y = 0.12 + state.altitude;
    aircraft.rotation.y = -state.yaw;
    aircraft.rotation.z = state.pitch;
    aircraft.rotation.x = -state.roll;
  }

  function emitTelemetry(now: number) {
    if (now - state.lastTelemetry < 130) return;
    state.lastTelemetry = now;
    const heading = ((90 - THREE.MathUtils.radToDeg(state.yaw)) % 360 + 360) % 360;
    const status: Telemetry["status"] = state.airborne
      ? "AIRBORNE"
      : state.pushback !== "complete" && state.pushback !== "idle"
        ? "PUSHBACK"
        : state.speed > 7
          ? "TAXI"
          : state.pushback === "complete"
            ? "PUSHBACK"
            : "PARKED";
    onTelemetry({
      speedKnots: state.speed,
      altitudeFeet: state.altitude * 32.808,
      heading,
      throttle: state.throttle,
      verticalSpeedFpm: state.verticalSpeed * 196.85,
      status
    });
  }

  function animate() {
    if (disposed) return;
    frameId = requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.045);
    updatePushback(delta);
    updateFlight(delta);
    controls.update();
    emitTelemetry(performance.now());
    renderer.render(scene, camera);
  }
  animate();

  const resizeObserver = new ResizeObserver(() => {
    const width = mount.clientWidth;
    const height = mount.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
    renderer.setSize(width, height);
  });
  resizeObserver.observe(mount);

  return {
    requestPushback,
    reset,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      controls.dispose();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const material = object.material;
          if (Array.isArray(material)) material.forEach((item) => item.dispose());
          else material.dispose();
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
      grassTexture.dispose();
      shortGrassTexture.dispose();
      asphaltTexture.dispose();
      taxiTexture.dispose();
      clock.stop();
    }
  };
}
