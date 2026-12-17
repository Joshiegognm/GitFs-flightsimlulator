export type StartMode = "gate" | "runway";

export interface AirportConfig {
  id: string;
  name: string;
  icao: string;
  city: string;
  country: string;
  runway: string;
  runwayLengthM: number;
}

export interface AircraftConfig {
  id: string;
  name: string;
  model: string;
  cruiseSpeedKt: number;
  maxTakeoffMassKg: number;
}

export interface PilotSession {
  callsign: string;
  preferredStart: StartMode;
  flightsLogged: number;
  lastFlightEvent: string | null;
  updatedAt: string;
}

export interface FlightLogEntry {
  id: string;
  event: "session-start" | "takeoff" | "landing";
  callsign: string;
  airport: string;
  aircraft: string;
  speedKt: number;
  altitudeFt: number;
  createdAt: string;
}

export interface FlightControlSettings {
  invertPitch: boolean;
  invertRoll: boolean;
  invertYaw: boolean;
  assistedFlight: boolean;
}

export interface TouchControls {
  pitch: number;
  roll: number;
  yaw: number;
}

export interface Telemetry {
  speedKt: number;
  altitudeFt: number;
  verticalSpeedFpm: number;
  heading: number;
  throttle: number;
  onGround: boolean;
  phase: string;
  gateAvailable: boolean;
  bridgeDeployed: boolean;
  cameraMode: "chase" | "cockpit";
  gearDown: boolean;
  parkingBrake: boolean;
  pitchDeg: number;
  rollDeg: number;
  flaps: number;
  assistedFlight: boolean;
}
