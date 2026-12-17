import * as THREE from "three";


let cachedFuselageTexture: THREE.CanvasTexture | null = null;
let cachedWingTexture: THREE.CanvasTexture | null = null;

function createFuselageTexture() {
  if (cachedFuselageTexture) return cachedFuselageTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 512;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Aircraft texture canvas unavailable");
  context.fillStyle = "#e9ece9";
  context.fillRect(0, 0, canvas.width, canvas.height);
  let seed = 9137;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 8200; i += 1) {
    const tone = Math.floor(210 + random() * 34);
    context.fillStyle = "rgba(" + tone + "," + tone + "," + tone + ",0.11)";
    context.fillRect(random() * canvas.width, random() * canvas.height, 1 + random() * 3, 1);
  }
  context.strokeStyle = "rgba(77,91,98,0.22)";
  context.lineWidth = 2;
  for (let x = 90; x < canvas.width; x += 118) {
    context.beginPath();
    context.moveTo(x, 34);
    context.lineTo(x, 478);
    context.stroke();
  }
  context.strokeStyle = "rgba(84,98,105,0.18)";
  context.lineWidth = 1.5;
  for (const y of [92, 416]) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(canvas.width, y);
    context.stroke();
  }
  for (let x = 145; x < canvas.width - 100; x += 290) {
    context.strokeStyle = "rgba(55,72,80,0.27)";
    context.strokeRect(x, 182, 52, 72);
    context.fillStyle = "rgba(42,58,67,0.26)";
    for (let p = 0; p < 4; p += 1) {
      context.beginPath(); context.arc(x + 7 + p * 12, 190, 2.1, 0, Math.PI * 2); context.fill();
      context.beginPath(); context.arc(x + 7 + p * 12, 246, 2.1, 0, Math.PI * 2); context.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  cachedFuselageTexture = texture;
  return texture;
}

function createWingTexture() {
  if (cachedWingTexture) return cachedWingTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Wing texture canvas unavailable");
  context.fillStyle = "#dfe4e1";
  context.fillRect(0, 0, canvas.width, canvas.height);
  let seed = 27531;
  const random = () => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 3200; i += 1) {
    const tone = Math.floor(145 + random() * 75);
    context.fillStyle = "rgba(" + tone + "," + tone + "," + tone + ",0.10)";
    context.fillRect(random() * canvas.width, random() * canvas.height, 2 + random() * 5, 1 + random() * 2);
  }
  context.fillStyle = "#bac4c5";
  context.fillRect(0, 0, canvas.width, 25);
  context.strokeStyle = "rgba(46,61,70,0.52)";
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(0, 28); context.lineTo(canvas.width, 28);
  context.moveTo(0, 355); context.lineTo(canvas.width, 355);
  context.moveTo(0, 432); context.lineTo(canvas.width, 432);
  context.stroke();
  for (const x of [115, 320, 525, 730, 920]) {
    context.strokeStyle = "rgba(55,70,77,0.48)";
    context.lineWidth = 2;
    context.strokeRect(x, 175, 115, 150);
    context.strokeRect(x + 10, 188, 95, 124);
  }
  context.strokeStyle = "rgba(57,72,80,0.38)";
  context.lineWidth = 1.5;
  for (let x = 45; x < 1000; x += 52) {
    context.beginPath(); context.moveTo(x, 32); context.lineTo(x + 7, 95); context.stroke();
  }
  context.fillStyle = "rgba(43,57,64,0.4)";
  for (let i = 0; i < 180; i += 1) {
    context.beginPath();
    context.arc(random() * canvas.width, 120 + random() * 330, 1.4, 0, Math.PI * 2);
    context.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  cachedWingTexture = texture;
  return texture;
}

function mat(color: THREE.ColorRepresentation, roughness = 0.55, metalness = 0.08) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function add(
  group: THREE.Group,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: [number, number, number],
  rotation?: [number, number, number]
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  if (rotation) mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function createWingShape() {
  const shape = new THREE.Shape();
  shape.moveTo(-8.5, 6.5);
  shape.lineTo(8.5, 6.5);
  shape.lineTo(31.5, 1.4);
  shape.lineTo(31.5, -3.0);
  shape.lineTo(8.5, -9.5);
  shape.lineTo(-8.5, -9.5);
  shape.lineTo(-31.5, -3.0);
  shape.lineTo(-31.5, 1.4);
  shape.closePath();
  return shape;
}

function createHorizontalTail() {
  const shape = new THREE.Shape();
  shape.moveTo(-4.2, 2.9);
  shape.lineTo(4.2, 2.9);
  shape.lineTo(14.2, 0.7);
  shape.lineTo(14.2, -2.0);
  shape.lineTo(4.2, -4.5);
  shape.lineTo(-4.2, -4.5);
  shape.lineTo(-14.2, -2.0);
  shape.lineTo(-14.2, 0.7);
  shape.closePath();
  return shape;
}

export function createAircraftModel(liveryColor: THREE.ColorRepresentation = 0x256a78): THREE.Group {
  const aircraft = new THREE.Group();
  const fuselageMat = mat(0xe6e8e5, 0.44, 0.12);
  fuselageMat.map = createFuselageTexture();
  fuselageMat.needsUpdate = true;
  const wingMat = mat(0xd8dcda, 0.56, 0.12);
  wingMat.map = createWingTexture();
  wingMat.needsUpdate = true;
  const undersideMat = mat(0x9ca8aa, 0.58, 0.12);
  const liveryMat = mat(liveryColor, 0.4, 0.16);
  const darkMat = mat(0x152630, 0.22, 0.22);
  const rubberMat = mat(0x171c1f, 0.93);
  const metalMat = mat(0x66757a, 0.35, 0.55);
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xe9f8ff,
    emissive: 0x8bc6e8,
    emissiveIntensity: 0.45,
    roughness: 0.28
  });

  // Pressure fuselage: a continuous lathed profile with a rounded nose and tapered tail.
  const profile = [
    new THREE.Vector2(0, -15.4),
    new THREE.Vector2(0.55, -15.1),
    new THREE.Vector2(1.1, -14.0),
    new THREE.Vector2(1.72, -11.8),
    new THREE.Vector2(2.05, -8.4),
    new THREE.Vector2(2.18, -3.0),
    new THREE.Vector2(2.2, 5.5),
    new THREE.Vector2(2.05, 10.2),
    new THREE.Vector2(1.55, 13.2),
    new THREE.Vector2(0.85, 14.8),
    new THREE.Vector2(0.2, 15.35),
    new THREE.Vector2(0, 15.4)
  ];
  const fuselage = add(aircraft, new THREE.LatheGeometry(profile, 40), fuselageMat, [0, 0, 0], [-Math.PI / 2, 0, 0]);
  fuselage.receiveShadow = true;

  // Wings use a swept extruded profile rather than a plain rectangular box.
  const wing = add(
    aircraft,
    new THREE.ExtrudeGeometry(createWingShape(), {
      depth: 0.68,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.16,
      bevelThickness: 0.12,
      curveSegments: 4
    }),
    wingMat,
    [0, -0.34, 0],
    [-Math.PI / 2, 0, 0]
  );
  wing.castShadow = true;

  const wingUnder = add(
    aircraft,
    new THREE.ExtrudeGeometry(createWingShape(), { depth: 0.22, bevelEnabled: false }),
    undersideMat,
    [0, -0.58, 0],
    [-Math.PI / 2, 0, 0]
  );
  wingUnder.scale.set(0.995, 0.995, 1);

  const tailplane = add(
    aircraft,
    new THREE.ExtrudeGeometry(createHorizontalTail(), { depth: 0.42, bevelEnabled: true, bevelSegments: 1, bevelSize: 0.08, bevelThickness: 0.08 }),
    wingMat,
    [0, -0.16, 12.7],
    [-Math.PI / 2, 0, 0]
  );
  tailplane.castShadow = true;

  // Movable A320 control surfaces; their deflection is driven by the flight model.
  const controlSurfaceMat = mat(0xaab5b7, 0.48, 0.2);
  const leftAileron = add(
    aircraft,
    new THREE.BoxGeometry(8.0, 0.075, 1.55),
    controlSurfaceMat,
    [-22.4, -0.275, 5.1]
  );
  const rightAileron = add(
    aircraft,
    new THREE.BoxGeometry(8.0, 0.075, 1.55),
    controlSurfaceMat,
    [22.4, -0.275, 5.1]
  );
  const elevator = add(
    aircraft,
    new THREE.BoxGeometry(19.2, 0.075, 1.5),
    controlSurfaceMat,
    [0, -0.13, 15.55]
  );
  const rudder = add(
    aircraft,
    new THREE.BoxGeometry(0.075, 5.4, 0.62),
    liveryMat,
    [0, 5.3, 13.22]
  );
  aircraft.userData.controlSurfaces = { leftAileron, rightAileron, elevator, rudder };

  const finShape = new THREE.Shape();
  finShape.moveTo(-2.3, 1.2);
  finShape.lineTo(2.3, 1.2);
  finShape.lineTo(1.4, 7.6);
  finShape.lineTo(0.2, 11.6);
  finShape.lineTo(-1.2, 10.7);
  finShape.lineTo(-2.1, 5.0);
  finShape.closePath();
  add(aircraft, new THREE.ExtrudeGeometry(finShape, { depth: 0.62, bevelEnabled: true, bevelSegments: 1, bevelSize: 0.12, bevelThickness: 0.1 }), liveryMat, [0, 0, 12.6], [0, 0, 0]);

  // Winglets and aerodynamic fences.
  for (const side of [-1, 1]) {
    const winglet = add(aircraft, new THREE.BoxGeometry(0.72, 3.0, 3.3), liveryMat, [side * 31.2, 1.2, -0.2]);
    winglet.rotation.z = side * -0.08;
    add(aircraft, new THREE.BoxGeometry(0.16, 1.0, 3.4), undersideMat, [side * 8.4, 0.08, -0.5]);
  }

  // Twin turbofan nacelles, intake lips, dark fan faces and rear exhausts.
  for (const side of [-1, 1]) {
    const x = side * 14.2;
    const nacelle = add(aircraft, new THREE.CylinderGeometry(1.78, 1.95, 8.7, 28, 1), fuselageMat, [x, -1.3, 0.0], [Math.PI / 2, 0, 0]);
    nacelle.castShadow = true;
    add(aircraft, new THREE.CylinderGeometry(1.56, 1.56, 0.18, 28), metalMat, [x, -1.3, -4.42], [Math.PI / 2, 0, 0]);
    add(aircraft, new THREE.CylinderGeometry(1.22, 1.22, 0.2, 24), darkMat, [x, -1.3, -4.54], [Math.PI / 2, 0, 0]);
    add(aircraft, new THREE.CylinderGeometry(0.91, 0.91, 0.32, 22), undersideMat, [x, -1.3, 4.43], [Math.PI / 2, 0, 0]);
    add(aircraft, new THREE.CylinderGeometry(0.68, 0.68, 0.1, 20), darkMat, [x, -1.3, 4.62], [Math.PI / 2, 0, 0]);
    // A subtle pylon connects each engine to the wing underside.
    add(aircraft, new THREE.BoxGeometry(2.1, 1.5, 5.2), undersideMat, [x, -0.8, -0.2]);
  }

  // Curved cockpit glazing and flush, rounded passenger windows.
  const cockpitGlassGeometry = new THREE.SphereGeometry(1, 18, 12);
  const passengerGlassGeometry = new THREE.SphereGeometry(1, 14, 10);
  for (const side of [-1, 1]) {
    const screen = add(
      aircraft,
      cockpitGlassGeometry,
      darkMat,
      [side * 0.55, 1.0, -13.45]
    );
    screen.scale.set(0.54, 0.36, 0.13);
    screen.rotation.z = side * -0.12;
    screen.rotation.y = side * 0.12;

    for (let i = 0; i < 16; i += 1) {
      const z = -8.1 + i * 1.12;
      const window = add(
        aircraft,
        passengerGlassGeometry,
        darkMat,
        [side * 2.045, 0.43, z]
      );
      window.scale.set(0.13, 0.23, 0.34);
    }

    // Restrained livery stripe and slim door seams sit close to the fuselage surface.
    add(aircraft, new THREE.BoxGeometry(0.045, 0.1, 20), liveryMat, [side * 2.17, -0.42, 0.2]);
    add(aircraft, new THREE.BoxGeometry(0.045, 2.5, 0.045), metalMat, [side * 2.16, 0.14, -2.0]);
    add(aircraft, new THREE.BoxGeometry(0.045, 2.5, 0.045), metalMat, [side * 2.16, 0.14, 7.0]);
  }

  // Main and nose landing gear are grouped so the flight simulator can retract them.
  const gearGroup = new THREE.Group();
  gearGroup.name = "A320 retractable landing gear";
  const makeWheel = (x: number, y: number, z: number, radius: number, width: number) => {
    add(gearGroup, new THREE.CylinderGeometry(radius, radius, width, 18), rubberMat, [x, y, z], [0, 0, Math.PI / 2]);
    add(gearGroup, new THREE.CylinderGeometry(radius * 0.42, radius * 0.42, width + 0.03, 16), metalMat, [x, y, z], [0, 0, Math.PI / 2]);
  };
  for (const side of [-1, 1]) {
    add(gearGroup, new THREE.CylinderGeometry(0.13, 0.19, 2.0, 10), metalMat, [side * 5.2, -2.0, 4.2]);
    makeWheel(side * 5.2, -2.95, 4.2, 0.82, 0.48);
    makeWheel(side * 5.2 + side * 0.72, -2.95, 4.2, 0.82, 0.48);
  }
  add(gearGroup, new THREE.CylinderGeometry(0.12, 0.16, 1.8, 10), metalMat, [0, -2.05, -10.8]);
  makeWheel(-0.35, -2.9, -10.8, 0.62, 0.36);
  makeWheel(0.35, -2.9, -10.8, 0.62, 0.36);
  aircraft.add(gearGroup);
  aircraft.userData.gearGroup = gearGroup;

  // Wing navigation lights and anti-collision beacons.
  for (const side of [-1, 1]) {
    const nav = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff3333 : 0x39e5a3 }));
    nav.position.set(side * 31.5, 0.05, -0.2);
    aircraft.add(nav);
  }
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xff4f3a, emissive: 0xd62a1e, emissiveIntensity: 1.2 });
  add(aircraft, new THREE.SphereGeometry(0.38, 10, 8), beaconMat, [0, 2.25, 3.0]);
  add(aircraft, new THREE.SphereGeometry(0.32, 10, 8), beaconMat, [0, 1.1, 13.8]);

  // Engine cowl decals, wing-root fairings and a small tail cap finish the silhouette.
  add(aircraft, new THREE.SphereGeometry(1.05, 16, 10), liveryMat, [0, 0.05, 14.1]);
  add(aircraft, new THREE.BoxGeometry(12.2, 0.16, 5.4), fuselageMat, [0, -0.45, -1.8]);
  add(aircraft, new THREE.BoxGeometry(12.2, 0.16, 5.4), fuselageMat, [0, -0.45, 3.3]);

  aircraft.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  return aircraft;
}
