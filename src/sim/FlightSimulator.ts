import * as THREE from "three";
import type { FlightLogEntry, StartMode, Telemetry } from "../shared/types";
import { createAircraftModel } from "./aircraft";
import { addAirportParkedAircraft, createAirportWorld, type AirportWorld } from "./world";

const GROUND_CLEARANCE = 3.42;
const METRES_PER_SECOND_TO_KNOTS = 1.943844;
const METRES_TO_FEET = 3.28084;

type FlightEvent = "takeoff" | "landing";

export class FlightSimulator {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly world: AirportWorld;
  private readonly aircraft: THREE.Group;
  private readonly canvas: HTMLCanvasElement;
  private readonly startMode: StartMode;
  private readonly onTelemetry: (telemetry: Telemetry) => void;
  private readonly onFlightEvent: (event: FlightEvent, telemetry: Telemetry) => void;
  private readonly pressed = new Set<string>();
  private readonly clock = new THREE.Clock();
  private animationFrame = 0;
  private telemetryElapsed = 0;
  private previousTime = 0;
  private speed = 0;
  private throttle = 0;
  private pitch = 0;
  private roll = 0;
  private yaw = 0;
  private verticalSpeed = 0;
  private onGround = true;
  private bridgeDeployed = false;
  private cameraMode: "chase" | "cinematic" = "chase";
  private gearDown = true;
  private braking = false;
  private disposed = false;
  private readonly position = new THREE.Vector3();
  private readonly forward = new THREE.Vector3(0, 0, -1);
  private readonly cameraTarget = new THREE.Vector3();
  private readonly cameraDesired = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();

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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xa9c5d2);
    this.scene.fog = new THREE.Fog(0xa9c5d2, 580, 1950);

    this.camera = new THREE.PerspectiveCamera(58, 1, 0.1, 4200);
    this.camera.position.set(0, 18, 54);

    this.addLighting();
    this.world = createAirportWorld(this.scene);
    addAirportParkedAircraft(this.scene);
    this.aircraft = createAircraftModel(0x1f7582);
    this.scene.add(this.aircraft);

    if (startMode === "gate") {
      this.position.set(190, GROUND_CLEARANCE, 0);
    } else {
      this.position.set(0, GROUND_CLEARANCE, 565);
    }
    this.aircraft.position.copy(this.position);
    this.previousTime = performance.now();

    window.addEventListener("resize", this.handleResize);
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
    window.addEventListener("blur", this.handleBlur);
    this.canvas.addEventListener("wheel", this.handleWheel, { passive: false });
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
    sun.shadow.mapSize.set(2048, 2048);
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
    const code = event.code;
    if ([
      "KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE",
      "ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight",
      "Space", "KeyC", "KeyG"
    ].includes(code)) {
      event.preventDefault();
    }
    if (!this.pressed.has(code)) {
      if (code === "KeyC") this.cameraMode = this.cameraMode === "chase" ? "cinematic" : "chase";
      if (code === "KeyG") this.gearDown = !this.gearDown;
    }
    this.pressed.add(code);
  };

  private handleKeyUp = (event: KeyboardEvent) => {
    this.pressed.delete(event.code);
  };

  private handleBlur = () => {
    this.pressed.clear();
  };

  private handleWheel = (event: WheelEvent) => {
    event.preventDefault();
    const zoom = event.deltaY > 0 ? 1.07 : 0.93;
    this.camera.fov = THREE.MathUtils.clamp(this.camera.fov * zoom, 38, 78);
    this.camera.updateProjectionMatrix();
  };

  snapshot(): Telemetry {
    return this.getTelemetry();
  }

  toggleCamera() {
    this.cameraMode = this.cameraMode === "chase" ? "cinematic" : "chase";
  }

  setThrottle(value: number) {
    this.throttle = THREE.MathUtils.clamp(value, 0, 100) / 100;
  }

  setBraking(value: boolean) {
    this.braking = value;
  }

  requestGate() {
    if (!this.getTelemetry().gateAvailable) return false;
    this.bridgeDeployed = !this.bridgeDeployed;
    return true;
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
    const throttleUp = this.pressed.has("ShiftLeft") || this.pressed.has("ShiftRight");
    const throttleDown = this.pressed.has("ControlLeft") || this.pressed.has("ControlRight");
    if (throttleUp) this.throttle = Math.min(1, this.throttle + dt * 0.19);
    if (throttleDown) this.throttle = Math.max(0, this.throttle - dt * 0.19);

    const pitchInput = (this.pressed.has("KeyW") ? 1 : 0) - (this.pressed.has("KeyS") ? 1 : 0);
    const rollInput = (this.pressed.has("KeyA") ? 1 : 0) - (this.pressed.has("KeyD") ? 1 : 0);
    const rudderInput = (this.pressed.has("KeyQ") ? 1 : 0) - (this.pressed.has("KeyE") ? 1 : 0);

    this.pitch = THREE.MathUtils.clamp(this.pitch + pitchInput * dt * 0.38, -0.42, 0.38);
    const targetRoll = this.onGround ? rollInput * 0.05 : rollInput * 0.68;
    this.roll += (targetRoll - this.roll) * (1 - Math.exp(-dt * (this.onGround ? 3.5 : 1.9)));

    const drag = 0.025 * this.speed + 0.0008 * this.speed * this.speed;
    const brakeForce = this.braking || this.pressed.has("Space") ? 13.5 : 0;
    const acceleration = this.throttle * 12 - drag - brakeForce;
    this.speed = Math.max(0, Math.min(145, this.speed + acceleration * dt));

    const turnRate = this.onGround
      ? rudderInput * Math.min(0.32, this.speed * 0.012)
      : Math.sin(this.roll) * 0.34 * Math.min(1.4, this.speed / 65) + rudderInput * 0.18;
    this.yaw += turnRate * dt;

    const orientation = new THREE.Euler(this.pitch, this.yaw, this.roll, "YXZ");
    this.aircraft.rotation.set(orientation.x, orientation.y, orientation.z, "YXZ");
    this.forward.set(0, 0, -1).applyEuler(orientation).normalize();

    const takeoffReady = this.speed > 68 && this.pitch > 0.075;
    if (this.onGround && takeoffReady) {
      this.onGround = false;
      this.verticalSpeed = 1.4;
      this.onFlightEvent("takeoff", this.getTelemetry());
    }

    if (this.onGround) {
      this.verticalSpeed = 0;
      this.position.y = this.world.getGroundHeight(this.position.x, this.position.z) + GROUND_CLEARANCE;
    } else {
      const liftRatio = THREE.MathUtils.clamp((this.speed - 38) / 37, 0, 1.25);
      const lift = liftRatio * Math.cos(this.roll);
      const verticalAcceleration = (lift - 1) * 9.81 + Math.sin(this.pitch) * 24 * liftRatio - this.verticalSpeed * 0.055;
      this.verticalSpeed += verticalAcceleration * dt;
      this.position.y += this.verticalSpeed * dt;
    }

    this.position.x += this.forward.x * this.speed * dt;
    this.position.z += this.forward.z * this.speed * dt;

    const ground = this.world.getGroundHeight(this.position.x, this.position.z) + GROUND_CLEARANCE;
    if (!this.onGround && this.position.y <= ground) {
      this.position.y = ground;
      this.onGround = true;
      this.verticalSpeed = 0;
      this.pitch = Math.min(this.pitch, 0.04);
      this.roll = 0;
      this.onFlightEvent("landing", this.getTelemetry());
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

  private updateCamera(delta: number) {
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3(1, 0, 0).applyAxisAngle(up, this.yaw);
    const backward = this.forward.clone().multiplyScalar(-1);
    if (this.cameraMode === "chase") {
      this.cameraDesired.copy(this.position)
        .addScaledVector(backward, 34)
        .addScaledVector(up, 12);
    } else {
      this.cameraDesired.copy(this.position)
        .addScaledVector(backward, 43)
        .addScaledVector(right, 22)
        .addScaledVector(up, 19);
    }
    this.cameraTarget.lerp(this.cameraDesired, 1 - Math.exp(-delta * 2.8));
    this.camera.position.copy(this.cameraTarget);
    this.lookTarget.copy(this.position)
      .addScaledVector(this.forward, 17)
      .add(new THREE.Vector3(0, 3.2, 0));
    this.camera.lookAt(this.lookTarget);
  }

  private getTelemetry(): Telemetry {
    const groundY = this.world.getGroundHeight(this.position.x, this.position.z);
    const altitudeAgl = Math.max(0, this.position.y - groundY - GROUND_CLEARANCE);
    const speedKt = this.speed * METRES_PER_SECOND_TO_KNOTS;
    const heading = (THREE.MathUtils.radToDeg(this.yaw) + 360) % 360;
    const gateAvailable = this.onGround
      && this.speed < 1.2
      && Math.abs(this.position.x - 190) < 18
      && Math.abs(this.position.z) < 29;
    let phase = "PARKED";
    if (!this.onGround) phase = altitudeAgl > 18 ? "AIRBORNE" : "ROTATION";
    else if (this.speed > 8) phase = "TAXI";
    else if (this.bridgeDeployed) phase = "AT GATE";
    return {
      speedKt,
      altitudeFt: altitudeAgl * METRES_TO_FEET,
      verticalSpeedFpm: this.verticalSpeed * METRES_TO_FEET * 60,
      heading,
      throttle: this.throttle * 100,
      onGround: this.onGround,
      phase,
      gateAvailable,
      bridgeDeployed: this.bridgeDeployed,
      cameraMode: this.cameraMode,
      gearDown: this.gearDown
    };
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.animationFrame);
    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("keyup", this.handleKeyUp);
    window.removeEventListener("blur", this.handleBlur);
    this.canvas.removeEventListener("wheel", this.handleWheel);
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
