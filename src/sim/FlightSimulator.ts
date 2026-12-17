import * as THREE from "three";
import type { FlightControlSettings, StartMode, Telemetry, TouchControls } from "../shared/types";
import { createAircraftModel } from "./aircraft";
import { addAirportParkedAircraft, createAirportWorld, type AirportWorld } from "./world";

const GRAVITY = 9.81;
const GROUND_CLEARANCE = 3.82;
const METRES_PER_SECOND_TO_KNOTS = 1.943844;
const METRES_TO_FEET = 3.28084;

const A320 = {
  mass: 70000,
  wingArea: 122.6,
  aspectRatio: 9.5,
  thrust: 205000,
  maxSpeed: 230,
  stallClean: 70,
  stallLanding: 54,
  wheelbase: 16.4,
  brakeMu: 0.4,
  maxSink: 3.8,
  alphaCommand: 0.15,
  liftSlope: 5.1,
  cleanClMax: 1.9,
  cleanCl0: 0.25,
  zeroLiftDrag: 0.024,
  oswald: 0.82
};

type FlightEvent = "takeoff" | "landing";

const DEFAULT_CONTROL_SETTINGS: FlightControlSettings = {
  invertPitch: false,
  invertRoll: false,
  invertYaw: false,
  assistedFlight: true
};

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);

export class FlightSimulator {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly world: AirportWorld;
  private readonly aircraft: THREE.Group;
  private readonly gearGroup: THREE.Group | null;
  private readonly canvas: HTMLCanvasElement;
  private readonly startMode: StartMode;
  private readonly onTelemetry: (telemetry: Telemetry) => void;
  private readonly onFlightEvent: (event: FlightEvent, telemetry: Telemetry) => void;
  private readonly pressed = new Set<string>();

  private animationFrame = 0;
  private telemetryElapsed = 0;
  private elapsedTime = 0;
  private previousTime = 0;
  private disposed = false;

  private readonly position = new THREE.Vector3();
  private readonly velocity = new THREE.Vector3();
  private readonly wind = new THREE.Vector3(4.2, 0, 0);
  private readonly forward = new THREE.Vector3(0, 0, -1);
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly right = new THREE.Vector3(1, 0, 0);
  private readonly airVelocity = new THREE.Vector3();
  private readonly force = new THREE.Vector3();
  private readonly liftDirection = new THREE.Vector3();
  private readonly desiredCamera = new THREE.Vector3();
  private readonly cameraTarget = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();
  private readonly temporary = new THREE.Vector3();
  private readonly deltaQuaternion = new THREE.Quaternion();
  private readonly localPitchQuaternion = new THREE.Quaternion();
  private readonly localRollQuaternion = new THREE.Quaternion();
  private readonly localYawQuaternion = new THREE.Quaternion();

  private throttle = 0;
  private pitchRate = 0;
  private rollRate = 0;
  private yawRate = 0;
  private alpha = 0;
  private verticalSpeed = 0;
  private onGround = true;
  private bridgeDeployed = false;
  private braking = true;
  private parkingBrake = true;
  private reverseThrust = false;
  private gearDown = true;
  private gearFraction = 1;
  private gearCompression = 0;
  private flaps = 1;
  private airborneTime = 0;

  private cameraMode: "chase" | "cockpit" = "chase";
  private cameraOrbitYaw = 0;
  private cameraOrbitPitch = 0.12;
  private cameraZoom = 1;
  private isDraggingCamera = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private controlSettings: FlightControlSettings = { ...DEFAULT_CONTROL_SETTINGS };
  private touchControls: TouchControls = { pitch: 0, roll: 0, yaw: 0 };

  constructor(
    canvas: HTMLCanvasElement,
    startMode: StartMode,
    onTelemetry: (telemetry: Telemetry) => void,
    onFlightEvent: (event: FlightEvent, telemetry: Telemetry) => void
  ) {
    this.canvas = canvas;
    this.startMode = startMode;
    this.onTelemetry = onTelemetry;
    this.onFlightEvent = onFlightEvent;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
      stencil: false,
      depth: true
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xa9c5d2);
    this.scene.fog = new THREE.Fog(0xa9c5d2, 580, 1950);

    this.camera = new THREE.PerspectiveCamera(58, 1, 0.1, 4200);
    this.camera.position.set(0, 18, 54);

    this.addLighting();
    this.world = createAirportWorld(this.scene);
    addAirportParkedAircraft(this.scene);
    this.aircraft = createAircraftModel(0x1f7582);
    this.gearGroup = this.aircraft.userData.gearGroup instanceof THREE.Group
      ? this.aircraft.userData.gearGroup
      : null;
    this.scene.add(this.aircraft);

    this.resetToStartPosition();
    this.previousTime = performance.now();

    window.addEventListener("resize", this.handleResize);
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
    window.addEventListener("blur", this.handleBlur);

    this.canvas.addEventListener("pointerdown", this.handlePointerDown);
    this.canvas.addEventListener("pointermove", this.handlePointerMove);
    this.canvas.addEventListener("pointerup", this.handlePointerUp);
    this.canvas.addEventListener("pointercancel", this.handlePointerUp);
    this.canvas.addEventListener("wheel", this.handleWheel, { passive: false });
    this.canvas.addEventListener("dblclick", this.resetCamera);
    this.canvas.style.cursor = "grab";

    this.handleResize();
    this.updateCamera(1);
    this.animationFrame = requestAnimationFrame(this.animate);
    this.onTelemetry(this.getTelemetry());
  }

  private addLighting() {
    const hemisphere = new THREE.HemisphereLight(0xc7e0ef, 0x56634b, 1.45);
    this.scene.add(hemisphere);

    const sun = new THREE.DirectionalLight(0xffe4be, 2.55);
    sun.position.set(-330, 420, -260);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1536, 1536);
    sun.shadow.camera.left = -580;
    sun.shadow.camera.right = 580;
    sun.shadow.camera.top = 580;
    sun.shadow.camera.bottom = -580;
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 1100;
    sun.shadow.bias = -0.00018;
    sun.shadow.normalBias = 0.035;
    sun.shadow.radius = 3;
    this.scene.add(sun);

    const skyFill = new THREE.DirectionalLight(0x9bc7e4, 0.42);
    skyFill.position.set(400, 140, 350);
    this.scene.add(skyFill);

    const ambient = new THREE.AmbientLight(0x52626b, 0.16);
    this.scene.add(ambient);
  }

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(1, this.canvas.clientWidth);
    const height = Math.max(1, this.canvas.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  };

  private handleKeyDown = (event: KeyboardEvent) => {
    const target = event.target;
    if (target instanceof HTMLElement && (
      target.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName)
    )) return;

    const code = event.code;
    if ([
      "KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE",
      "ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight",
      "Space", "KeyB", "KeyC", "KeyG", "KeyF", "KeyV",
      "KeyX", "KeyZ", "KeyR"
    ].includes(code)) {
      event.preventDefault();
    }

    if (!this.pressed.has(code)) {
      if (code === "KeyC") this.toggleCamera();
      if (code === "KeyG") this.toggleLandingGear();
      if (code === "KeyF") this.flaps = Math.min(3, this.flaps + 1);
      if (code === "KeyV") this.flaps = Math.max(0, this.flaps - 1);
      if (code === "KeyX") {
        this.parkingBrake = !this.parkingBrake;
        this.braking = this.parkingBrake;
      }
      if (code === "KeyR") this.reset();
    }
    this.pressed.add(code);
  };

  private handleKeyUp = (event: KeyboardEvent) => {
    this.pressed.delete(event.code);
    if (event.code === "KeyZ") this.reverseThrust = false;
  };

  private handleBlur = () => {
    this.pressed.clear();
    this.isDraggingCamera = false;
    this.touchControls = { pitch: 0, roll: 0, yaw: 0 };
    this.reverseThrust = false;
  };

  private handlePointerDown = (event: PointerEvent) => {
    if (this.cameraMode !== "chase" || event.button !== 0) return;
    this.isDraggingCamera = true;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
    this.canvas.style.cursor = "grabbing";
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is not available in every embedded browser.
    }
  };

  private handlePointerMove = (event: PointerEvent) => {
    if (!this.isDraggingCamera || this.cameraMode !== "chase") return;
    const dx = event.clientX - this.lastPointerX;
    const dy = event.clientY - this.lastPointerY;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
    this.cameraOrbitYaw -= dx * 0.006;
    this.cameraOrbitPitch = THREE.MathUtils.clamp(
      this.cameraOrbitPitch - dy * 0.005,
      -1.15,
      1.25
    );
  };

  private handlePointerUp = (event: PointerEvent) => {
    this.isDraggingCamera = false;
    this.canvas.style.cursor = "grab";
    try {
      if (this.canvas.hasPointerCapture(event.pointerId)) {
        this.canvas.releasePointerCapture(event.pointerId);
      }
    } catch {
      // The pointer may already have been released by the browser.
    }
  };

  private handleWheel = (event: WheelEvent) => {
    if (this.cameraMode !== "chase") return;
    event.preventDefault();
    this.cameraZoom = THREE.MathUtils.clamp(
      this.cameraZoom + event.deltaY * 0.001,
      0.55,
      2.4
    );
  };

  private resetCamera = () => {
    this.cameraOrbitYaw = 0;
    this.cameraOrbitPitch = 0.12;
    this.cameraZoom = 1;
  };

  snapshot(): Telemetry {
    return this.getTelemetry();
  }

  toggleCamera() {
    this.cameraMode = this.cameraMode === "chase" ? "cockpit" : "chase";
  }

  setThrottle(value: number) {
    this.throttle = THREE.MathUtils.clamp(value, 0, 100) / 100;
    if (this.throttle > 0.01 && this.parkingBrake) {
      this.parkingBrake = false;
      this.braking = false;
    }
  }

  setBraking(value: boolean) {
    this.braking = value;
    this.parkingBrake = value;
  }

  setControlSettings(settings: FlightControlSettings) {
    this.controlSettings = {
      invertPitch: !!settings.invertPitch,
      invertRoll: !!settings.invertRoll,
      invertYaw: !!settings.invertYaw,
      assistedFlight: settings.assistedFlight !== false
    };
  }

  setTouchControls(controls: TouchControls) {
    this.touchControls = {
      pitch: THREE.MathUtils.clamp(Number(controls.pitch) || 0, -1, 1),
      roll: THREE.MathUtils.clamp(Number(controls.roll) || 0, -1, 1),
      yaw: THREE.MathUtils.clamp(Number(controls.yaw) || 0, -1, 1)
    };
  }

  setTouchRudder(value: number) {
    this.touchControls.yaw = THREE.MathUtils.clamp(value, -1, 1);
  }

  requestGate() {
    if (!this.getTelemetry().gateAvailable) return false;
    this.bridgeDeployed = !this.bridgeDeployed;
    return true;
  }

  private toggleLandingGear() {
    if (this.onGround) return;
    this.gearDown = !this.gearDown;
  }

  reset() {
    this.throttle = 0;
    this.pitchRate = 0;
    this.rollRate = 0;
    this.yawRate = 0;
    this.velocity.set(0, 0, 0);
    this.verticalSpeed = 0;
    this.alpha = 0;
    this.onGround = true;
    this.parkingBrake = true;
    this.braking = true;
    this.reverseThrust = false;
    this.gearDown = true;
    this.gearFraction = 1;
    this.gearCompression = 0;
    this.flaps = 1;
    this.bridgeDeployed = false;
    this.airborneTime = 0;
    this.pressed.clear();
    this.touchControls = { pitch: 0, roll: 0, yaw: 0 };
    this.aircraft.quaternion.identity();
    this.resetToStartPosition();
    this.cameraMode = "chase";
    this.resetCamera();
    this.onTelemetry(this.getTelemetry());
  }

  private resetToStartPosition() {
    const x = this.startMode === "gate" ? 190 : 0;
    const z = this.startMode === "gate" ? 0 : 565;
    const ground = this.world.getGroundHeight(x, z);
    this.position.set(x, ground + GROUND_CLEARANCE, z);
    this.aircraft.position.copy(this.position);
    this.aircraft.quaternion.identity();
    this.forward.set(0, 0, -1);
    this.velocity.set(0, 0, 0);
  }

  private animate = (time: number) => {
    if (this.disposed) return;
    const delta = Math.min((time - this.previousTime) / 1000, 0.05);
    this.previousTime = time;
    this.update(delta);
    this.renderer.render(this.scene, this.camera);
    this.animationFrame = requestAnimationFrame(this.animate);
  };

  private update(delta: number) {
    const dt = Math.max(0.001, delta);
    this.elapsedTime += dt;
    this.wind.set(
      4.2 + Math.sin(this.elapsedTime * 0.13) * 1.1,
      0,
      Math.sin(this.elapsedTime * 0.09 + 1.4) * 0.7
    );

    const throttleUp = this.pressed.has("ShiftLeft") || this.pressed.has("ShiftRight");
    const throttleDown = this.pressed.has("ControlLeft") || this.pressed.has("ControlRight");
    if (throttleUp) this.throttle = Math.min(1, this.throttle + dt * 0.19);
    if (throttleDown) this.throttle = Math.max(0, this.throttle - dt * 0.19);
    if (this.throttle > 0.01 && this.parkingBrake) {
      this.parkingBrake = false;
      this.braking = false;
    }

    this.reverseThrust = this.pressed.has("KeyZ") && this.onGround && this.velocity.length() > 2;

    const pitchInputRaw =
      (this.pressed.has("KeyW") ? 1 : 0) -
      (this.pressed.has("KeyS") ? 1 : 0) +
      this.touchControls.pitch;
    const rollInputRaw =
      (this.pressed.has("KeyD") ? 1 : 0) -
      (this.pressed.has("KeyA") ? 1 : 0) +
      this.touchControls.roll;
    const yawInputRaw =
      (this.pressed.has("KeyE") ? 1 : 0) -
      (this.pressed.has("KeyQ") ? 1 : 0) +
      this.touchControls.yaw;

    const pitchInput = THREE.MathUtils.clamp(
      pitchInputRaw * (this.controlSettings.invertPitch ? -1 : 1),
      -1,
      1
    );
    const rollInput = THREE.MathUtils.clamp(
      rollInputRaw * (this.controlSettings.invertRoll ? -1 : 1),
      -1,
      1
    );
    const yawInput = THREE.MathUtils.clamp(
      yawInputRaw * (this.controlSettings.invertYaw ? -1 : 1),
      -1,
      1
    );

    const surfaces = this.aircraft.userData.controlSurfaces as {
      leftAileron?: THREE.Object3D;
      rightAileron?: THREE.Object3D;
      elevator?: THREE.Object3D;
      rudder?: THREE.Object3D;
    } | undefined;
    if (surfaces) {
      if (surfaces.elevator) surfaces.elevator.rotation.x = -pitchInput * 0.24;
      if (surfaces.leftAileron) surfaces.leftAileron.rotation.x = -rollInput * 0.22;
      if (surfaces.rightAileron) surfaces.rightAileron.rotation.x = rollInput * 0.22;
      if (surfaces.rudder) surfaces.rudder.rotation.y = yawInput * 0.24;
    }

    const steps = Math.min(5, Math.max(1, Math.ceil(dt / 0.012)));
    const h = dt / steps;
    for (let i = 0; i < steps; i += 1) {
      this.physicsStep(h, pitchInput, rollInput, yawInput);
    }

    const targetGearFraction = this.gearDown ? 1 : 0;
    this.gearFraction +=
      Math.sign(targetGearFraction - this.gearFraction) *
      Math.min(Math.abs(targetGearFraction - this.gearFraction), dt * 0.22);
    if (this.gearGroup) {
      this.gearGroup.scale.y = 0.04 + 0.96 * this.gearFraction;
      this.gearGroup.position.y = this.gearCompression;
      this.gearGroup.visible = this.gearFraction > 0.02;
    }

    this.aircraft.position.copy(this.position);
    this.world.update(dt, this.bridgeDeployed);
    this.updateCamera(dt);

    this.telemetryElapsed += dt;
    if (this.telemetryElapsed >= 0.12) {
      this.telemetryElapsed = 0;
      this.onTelemetry(this.getTelemetry());
    }
  }

  private physicsStep(
    dt: number,
    pitchInput: number,
    rollInput: number,
    yawInput: number
  ) {
    const groundY = this.world.getGroundHeight(this.position.x, this.position.z);
    const clearance = this.position.y - groundY - (GROUND_CLEARANCE - this.gearCompression);

    this.forward.set(0, 0, -1).applyQuaternion(this.aircraft.quaternion).normalize();
    this.up.set(0, 1, 0).applyQuaternion(this.aircraft.quaternion).normalize();
    this.right.set(1, 0, 0).applyQuaternion(this.aircraft.quaternion).normalize();

    this.airVelocity.copy(this.velocity).sub(this.wind);
    const speed = this.airVelocity.length();
    const rho = 1.225 * Math.exp(-Math.max(0, this.position.y) / 8500);
    const dynamicPressure = 0.5 * rho * speed * speed;
    // Aerodynamic angles must use airflow relative to the aircraft, not ground track.
    const forwardSpeed = this.airVelocity.dot(this.forward);
    const verticalBodySpeed = this.airVelocity.dot(this.up);
    const sideSpeed = this.airVelocity.dot(this.right);

    let alpha = 0;
    let beta = 0;
    if (speed > 3) {
      alpha = Math.atan2(-verticalBodySpeed, Math.max(forwardSpeed, 0.5));
      beta = Math.atan2(sideSpeed, Math.max(Math.abs(forwardSpeed), 0.5));
    }
    alpha = THREE.MathUtils.clamp(alpha, -0.7, 1.0);
    beta = THREE.MathUtils.clamp(beta, -0.8, 0.8);
    this.alpha = alpha;

    const flapLift = [0, 0.16, 0.31, 0.46][this.flaps] ?? 0;
    const flapDrag = [0, 0.008, 0.018, 0.032][this.flaps] ?? 0;
    const cl0 = A320.cleanCl0 + flapLift * 0.52;
    const clMax = A320.cleanClMax + flapLift * 1.08;
    const stallAlpha = (clMax - cl0) / A320.liftSlope;

    let cl = alpha <= stallAlpha
      ? cl0 + A320.liftSlope * Math.max(alpha, -0.4)
      : clMax * Math.max(0.4, 1 - (alpha - stallAlpha) * 3.2);
    cl = THREE.MathUtils.clamp(cl, -0.45, clMax);
    const stalled = alpha > stallAlpha && speed > 8 && clearance > 1;

    const groundEffect = 1 - 0.18 * (1 - THREE.MathUtils.smoothstep(Math.max(0, clearance), 0, 16));
    let cd = A320.zeroLiftDrag +
      (1 / (Math.PI * A320.aspectRatio * A320.oswald)) * cl * cl * groundEffect +
      flapDrag +
      0.018 * this.gearFraction;
    const overspeed = speed > A320.maxSpeed;
    if (overspeed) {
      const excess = speed / A320.maxSpeed - 1;
      cd += Math.min(0.7, excess * excess * 4.5 + excess * 0.08);
    }

    const thrustFraction = THREE.MathUtils.clamp(this.throttle, 0, 1);
    const densityRatio = THREE.MathUtils.clamp(rho / 1.225, 0.42, 1.04);
    const ramFactor = THREE.MathUtils.clamp(1 - 0.15 * speed / A320.maxSpeed, 0.72, 1);
    let thrust = A320.thrust * thrustFraction * densityRatio * ramFactor;
    if (this.reverseThrust && this.onGround && speed > 2) {
      thrust = -0.36 * A320.thrust * Math.max(0.55, thrustFraction) * ramFactor;
    }

    this.force.set(0, -A320.mass * GRAVITY, 0);
    let liftMagnitude = 0;
    if (speed > 1 && dynamicPressure > 0) {
      const velocityDirection = this.temporary.copy(this.airVelocity).normalize();
      this.liftDirection.copy(this.up)
        .addScaledVector(velocityDirection, -this.up.dot(velocityDirection));
      if (this.liftDirection.lengthSq() > 1e-6) {
        this.liftDirection.normalize();
        liftMagnitude = dynamicPressure * A320.wingArea * cl * (1 + 0.035 * (1 - groundEffect));
        this.force.addScaledVector(this.liftDirection, liftMagnitude);
      }
      this.force.addScaledVector(velocityDirection, -dynamicPressure * A320.wingArea * cd);
      this.force.addScaledVector(this.right, -dynamicPressure * A320.wingArea * 1.9 * beta);
    }
    this.force.addScaledVector(this.forward, thrust);

    const euler = new THREE.Euler().setFromQuaternion(this.aircraft.quaternion, "YXZ");
    const bank = -euler.z;
    const effectiveness = THREE.MathUtils.clamp(
      (speed * speed) / (A320.stallClean * A320.stallClean),
      0,
      1.6
    );
    const effectiveControl = Math.min(effectiveness, 1.3);

    let alphaTrim = 0.04;
    if (this.controlSettings.assistedFlight && speed > 20 && !this.onGround) {
      const gammaPath = Math.asin(THREE.MathUtils.clamp(
        this.velocity.y / Math.max(speed, 1),
        -1,
        1
      ));
      const loadFactor = THREE.MathUtils.clamp(
        Math.cos(gammaPath) / Math.max(0.5, Math.cos(bank)),
        0.4,
        1.8
      );
      const requiredCl = (A320.mass * GRAVITY * loadFactor) /
        Math.max(1, dynamicPressure * A320.wingArea);
      alphaTrim = THREE.MathUtils.clamp(
        (requiredCl - cl0) / A320.liftSlope,
        -0.05,
        stallAlpha * 0.55
      );
    } else if (!this.controlSettings.assistedFlight && !this.onGround) {
      const trimSpeed = A320.stallClean * 1.3;
      const trimPressure = 0.5 * rho * trimSpeed * trimSpeed;
      const requiredCl = (A320.mass * GRAVITY) /
        Math.max(1, trimPressure * A320.wingArea);
      alphaTrim = THREE.MathUtils.clamp(
        (requiredCl - cl0) / A320.liftSlope,
        -0.05,
        stallAlpha * 0.6
      );
    }

    const flareFactor = this.gearDown && !this.onGround
      ? 1 - THREE.MathUtils.smoothstep(Math.max(0, clearance), 1.5, 10)
      : 0;
    if (this.velocity.y < -0.6) alphaTrim += flareFactor * 0.035;

    const gLimit = THREE.MathUtils.clamp(
      (A320.stallClean * A320.stallClean) / Math.max(speed * speed, 1),
      0.12,
      1
    );
    const pitchCommand = Math.min(A320.alphaCommand, stallAlpha * 0.85) *
      (this.controlSettings.assistedFlight ? 1 : Math.max(gLimit, 0.35));
    const pitchGain = 4 * 1.6 + 1.5;
    const rotationAuthority = this.onGround
      ? THREE.MathUtils.smoothstep(speed, 28, 58)
      : 1;
    let pitchAcceleration =
      (pitchInput * rotationAuthority * pitchCommand * (pitchInput > 0 ? 1 : 0.8) + alphaTrim - alpha) *
      pitchGain * effectiveControl;
    pitchAcceleration -= this.pitchRate * (2.2 + 1.2 * Math.sqrt(pitchGain));

    let rollAcceleration =
      rollInput * 2.8 * effectiveness -
      this.rollRate * 3.2 -
      0.35 * beta * effectiveness;
    if (this.controlSettings.assistedFlight && rollInput === 0) {
      rollAcceleration += Math.sin(bank) * 1.5 * Math.min(effectiveness, 1);
    }

    let yawAcceleration =
      yawInput * 0.5 * effectiveness -
      this.yawRate * 3.5 +
      (this.controlSettings.assistedFlight ? 4.2 : 2.6) * beta *
        Math.min(effectiveness, 1.2);

    if (stalled) {
      const depth = alpha - stallAlpha;
      pitchAcceleration -= depth * (this.controlSettings.assistedFlight ? 5 : 9) *
        Math.max(effectiveness, 0.3);
      rollAcceleration += Math.sin(this.airborneTime * 13.7) *
        depth * (this.controlSettings.assistedFlight ? 2.5 : 6);
    }
    if (this.controlSettings.assistedFlight && alpha > stallAlpha * 0.92) {
      pitchAcceleration -= (alpha - stallAlpha * 0.92) * 10;
    }

    this.pitchRate = THREE.MathUtils.clamp(this.pitchRate + pitchAcceleration * dt, -0.16, 0.16);
    this.rollRate = THREE.MathUtils.clamp(this.rollRate + rollAcceleration * dt, -0.62, 0.62);
    this.yawRate = THREE.MathUtils.clamp(this.yawRate + yawAcceleration * dt, -0.34, 0.34);

    if (this.onGround) {
      // Nose-wheel steering takes authority over the yaw rate while the tyres are loaded.
      const wheelSpeed = this.velocity.dot(this.forward);
      const steerInput = yawInput + rollInput * 0.5;
      const steeringAngle = steerInput * 0.85 /
        (1 + Math.abs(wheelSpeed) / 14);
      const targetYawRate = wheelSpeed * Math.tan(steeringAngle) / A320.wheelbase;
      this.yawRate += (targetYawRate - this.yawRate) * Math.min(1, dt * 8);
      this.rollRate = 0;
    }

    this.deltaQuaternion.setFromAxisAngle(AXIS_X, this.pitchRate * dt);
    this.aircraft.quaternion.multiply(this.deltaQuaternion);
    this.localRollQuaternion.setFromAxisAngle(AXIS_Z, -this.rollRate * dt);
    this.aircraft.quaternion.multiply(this.localRollQuaternion);
    this.localYawQuaternion.setFromAxisAngle(AXIS_Y, -this.yawRate * dt);
    this.aircraft.quaternion.multiply(this.localYawQuaternion);
    this.aircraft.quaternion.normalize();

    const wheelBrake = this.braking ||
      this.pressed.has("Space") ||
      this.pressed.has("KeyB");
    const normalForce = Math.max(0, A320.mass * GRAVITY - Math.max(0, liftMagnitude));
    const contact = clearance <= 0.035 &&
      !(this.force.y > 0 && this.velocity.y > -0.2 &&
        this.force.y > 0.001 * A320.mass && clearance > 0.001);

    const wasAirborne = !this.onGround;
    if (contact) {
      const impactSinkRate = Math.max(0, -this.velocity.y);
      const suspensionTarget = this.gearDown
        ? THREE.MathUtils.clamp(
            (normalForce / (A320.mass * GRAVITY)) * 0.13 + impactSinkRate * 0.03,
            0,
            0.32
          )
        : 0;
      this.gearCompression +=
        (suspensionTarget - this.gearCompression) * Math.min(1, dt * 18);
      this.onGround = true;
      this.position.y = groundY + GROUND_CLEARANCE - this.gearCompression;
      this.velocity.y = 0;
      this.verticalSpeed = 0;

      this.forward.set(0, 0, -1).applyQuaternion(this.aircraft.quaternion);
      this.forward.y = 0;
      if (this.forward.lengthSq() < 1e-6) this.forward.set(0, 0, -1);
      this.forward.normalize();
      this.right.set(-this.forward.z, 0, this.forward.x).normalize();

      let forwardVelocity = this.velocity.dot(this.forward);
      let lateralVelocity = this.velocity.dot(this.right);
      const forwardForce = this.force.dot(this.forward);
      const frictionCoefficient = 0.008 + (wheelBrake ? A320.brakeMu : 0);
      let rollingFriction = frictionCoefficient * normalForce;
      if (this.parkingBrake) rollingFriction = Math.max(rollingFriction, 0.6 * normalForce);
      if (Math.abs(forwardVelocity) < 0.06 && Math.abs(forwardForce) <= rollingFriction) {
        forwardVelocity = 0;
      } else {
        const direction = forwardVelocity !== 0 ? Math.sign(forwardVelocity) : Math.sign(forwardForce);
        const nextVelocity = forwardVelocity +
          ((forwardForce - direction * rollingFriction) / A320.mass) * dt;
        forwardVelocity = forwardVelocity !== 0 && forwardVelocity * nextVelocity < 0
          ? (Math.abs(forwardForce) <= rollingFriction ? 0 : nextVelocity)
          : nextVelocity;
      }
      lateralVelocity *= Math.exp(-dt * 7.5);
      this.velocity.copy(this.forward).multiplyScalar(forwardVelocity)
        .addScaledVector(this.right, lateralVelocity);

      if (liftMagnitude > A320.mass * GRAVITY * 1.015 && !wasAirborne) {
        this.onGround = false;
        this.airborneTime = 0;
        this.position.y = groundY + GROUND_CLEARANCE + 0.04;
        this.velocity.y = Math.max(0, this.force.y / A320.mass * dt);
        this.onFlightEvent("takeoff", this.getTelemetry());
      } else if (wasAirborne) {
        this.position.y = groundY + GROUND_CLEARANCE - this.gearCompression;
        this.onGround = true;
        this.onFlightEvent("landing", this.getTelemetry());
      } else {
        this.position.y = groundY + GROUND_CLEARANCE - this.gearCompression;
      }
    } else {
      this.gearCompression += (0 - this.gearCompression) * Math.min(1, dt * 7);
      if (this.onGround) {
        this.onGround = false;
        this.airborneTime = 0;
      }
      this.airborneTime += dt;
      this.velocity.addScaledVector(this.force, dt / A320.mass);
      const airspeed = this.velocity.length();
      if (airspeed > A320.maxSpeed * 1.15) {
        this.velocity.multiplyScalar((A320.maxSpeed * 1.15) / airspeed);
      }
    }

    this.position.addScaledVector(this.velocity, dt);

    const nextGroundY = this.world.getGroundHeight(this.position.x, this.position.z);
    const nextClearance = this.position.y - nextGroundY - (GROUND_CLEARANCE - this.gearCompression);
    if (!this.onGround && nextClearance <= 0) {
      const sinkRate = Math.max(0, -this.velocity.y);
      this.position.y = nextGroundY + GROUND_CLEARANCE - this.gearCompression;
      this.velocity.y = 0;
      this.verticalSpeed = 0;
      this.onGround = true;
      this.pitchRate *= 0.25;
      this.rollRate *= 0.2;
      if (this.gearDown && sinkRate <= A320.maxSink) {
        this.onFlightEvent("landing", this.getTelemetry());
      } else if (!this.gearDown || sinkRate > A320.maxSink) {
        this.onFlightEvent("landing", this.getTelemetry());
      }
    }

    if (this.onGround && this.velocity.length() < 0.3) {
      this.velocity.set(0, 0, 0);
    }
    this.verticalSpeed = this.velocity.y;
  }

  private updateCamera(delta: number) {
    this.forward.set(0, 0, -1).applyQuaternion(this.aircraft.quaternion).normalize();
    this.up.set(0, 1, 0).applyQuaternion(this.aircraft.quaternion).normalize();

    if (this.cameraMode === "cockpit") {
      const cockpitOffset = new THREE.Vector3(0, 2.1, -12.8)
        .applyQuaternion(this.aircraft.quaternion);
      this.desiredCamera.copy(this.position).add(cockpitOffset);
      this.cameraTarget.lerp(this.desiredCamera, 1 - Math.exp(-delta * 8));
      this.camera.position.copy(this.cameraTarget);
      this.lookTarget.copy(this.position).addScaledVector(this.forward, 36);
      this.camera.up.copy(this.up);
      this.camera.lookAt(this.lookTarget);
      return;
    }

    const backward = this.forward.clone().negate();
    const orbitYaw = new THREE.Quaternion().setFromAxisAngle(AXIS_Y, this.cameraOrbitYaw);
    backward.applyQuaternion(orbitYaw);
    const rightAxis = new THREE.Vector3().crossVectors(AXIS_Y, backward).normalize();
    if (rightAxis.lengthSq() < 1e-6) rightAxis.set(1, 0, 0);
    const orbitPitch = new THREE.Quaternion().setFromAxisAngle(rightAxis, this.cameraOrbitPitch);
    backward.applyQuaternion(orbitPitch);

    const distance = 39 * this.cameraZoom;
    const heightBoost = new THREE.Vector3(
      0,
      13 * Math.cos(this.cameraOrbitPitch * 0.6),
      0
    );
    this.desiredCamera.copy(this.position)
      .addScaledVector(backward, distance)
      .add(heightBoost);
    const cameraSmoothing = this.isDraggingCamera
      ? 0.4
      : 1 - Math.pow(0.001, Math.max(delta, 0.001));
    this.cameraTarget.lerp(this.desiredCamera, cameraSmoothing);
    this.camera.position.copy(this.cameraTarget);
    this.lookTarget.copy(this.position)
      .addScaledVector(this.forward, 18)
      .add(new THREE.Vector3(0, 3.0, 0));
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.lookTarget);
  }

  private getTelemetry(): Telemetry {
    const groundY = this.world.getGroundHeight(this.position.x, this.position.z);
    const altitudeAgl = Math.max(0, this.position.y - groundY - (GROUND_CLEARANCE - this.gearCompression));
    const speed = this.onGround ? this.velocity.length() : this.velocity.clone().sub(this.wind).length();
    const speedKt = speed * METRES_PER_SECOND_TO_KNOTS;
    const euler = new THREE.Euler().setFromQuaternion(this.aircraft.quaternion, "YXZ");
    const heading = ((360 - THREE.MathUtils.radToDeg(euler.y)) % 360 + 360) % 360;
    const gateAvailable = this.onGround &&
      speed < 1.2 &&
      Math.abs(this.position.x - 190) < 18 &&
      Math.abs(this.position.z) < 29;
    let phase = "PARKED";
    if (!this.onGround) phase = altitudeAgl > 18 ? "AIRBORNE" : "ROTATION";
    else if (speedKt > 8) phase = "TAXI";
    else if (this.bridgeDeployed) phase = "AT GATE";
    return {
      speedKt,
      altitudeFt: altitudeAgl * METRES_TO_FEET,
      verticalSpeedFpm: this.velocity.y * METRES_TO_FEET * 60,
      heading,
      throttle: this.throttle * 100,
      onGround: this.onGround,
      phase,
      gateAvailable,
      bridgeDeployed: this.bridgeDeployed,
      cameraMode: this.cameraMode,
      gearDown: this.gearDown,
      parkingBrake: this.parkingBrake,
      pitchDeg: THREE.MathUtils.radToDeg(euler.x),
      rollDeg: -THREE.MathUtils.radToDeg(euler.z),
      flaps: this.flaps,
      assistedFlight: this.controlSettings.assistedFlight
    };
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.animationFrame);
    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("keyup", this.handleKeyUp);
    window.removeEventListener("blur", this.handleBlur);
    this.canvas.removeEventListener("pointerdown", this.handlePointerDown);
    this.canvas.removeEventListener("pointermove", this.handlePointerMove);
    this.canvas.removeEventListener("pointerup", this.handlePointerUp);
    this.canvas.removeEventListener("pointercancel", this.handlePointerUp);
    this.canvas.removeEventListener("wheel", this.handleWheel);
    this.canvas.removeEventListener("dblclick", this.resetCamera);
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      }
    });
    this.renderer.dispose();
  }
}
