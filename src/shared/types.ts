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
  cameraMode: "chase" | "cinematic";
  gearDown: boolean;
}
