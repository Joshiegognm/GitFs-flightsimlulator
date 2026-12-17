import * as THREE from "three";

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
  const fuselageMat = mat(0xe6e8e5, 0.38, 0.16);
  const wingMat = mat(0xd8dcda, 0.5, 0.12);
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

  // Cockpit glazing and side passenger windows.
  for (const side of [-1, 1]) {
    const screen = add(aircraft, new THREE.BoxGeometry(0.92, 0.78, 0.16), darkMat, [side * 0.7, 0.7, -13.45]);
    screen.rotation.x = -0.2;
    screen.rotation.y = side * 0.09;
    for (let i = 0; i < 12; i += 1) {
      const z = -8.2 + i * 1.25;
      add(aircraft, new THREE.BoxGeometry(0.12, 0.62, 0.78), darkMat, [side * 2.13, 0.43, z]);
    }
    // A thin coloured stripe and door outlines add scale cues to the fuselage.
    add(aircraft, new THREE.BoxGeometry(0.1, 0.26, 20), liveryMat, [side * 2.17, -0.4, 0.2]);
    add(aircraft, new THREE.BoxGeometry(0.12, 2.6, 0.08), metalMat, [side * 2.17, 0.15, -2.0]);
    add(aircraft, new THREE.BoxGeometry(0.12, 2.6, 0.08), metalMat, [side * 2.17, 0.15, 7.0]);
  }

  // Main and nose landing gear, including paired tyres and oleo struts.
  const makeWheel = (x: number, y: number, z: number, radius: number, width: number) => {
    add(aircraft, new THREE.CylinderGeometry(radius, radius, width, 18), rubberMat, [x, y, z], [0, 0, Math.PI / 2]);
    add(aircraft, new THREE.CylinderGeometry(radius * 0.42, radius * 0.42, width + 0.03, 16), metalMat, [x, y, z], [0, 0, Math.PI / 2]);
  };
  for (const side of [-1, 1]) {
    add(aircraft, new THREE.CylinderGeometry(0.13, 0.19, 2.0, 10), metalMat, [side * 5.2, -2.0, 4.2]);
    makeWheel(side * 5.2, -2.95, 4.2, 0.82, 0.48);
    makeWheel(side * 5.2 + side * 0.72, -2.95, 4.2, 0.82, 0.48);
  }
  add(aircraft, new THREE.CylinderGeometry(0.12, 0.16, 1.8, 10), metalMat, [0, -2.05, -10.8]);
  makeWheel(-0.35, -2.9, -10.8, 0.62, 0.36);
  makeWheel(0.35, -2.9, -10.8, 0.62, 0.36);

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
