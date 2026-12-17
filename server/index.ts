import express, { type Request, type Response } from "express";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const port = Number(process.env.PORT || 3001);
const rootDir = dirname(fileURLToPath(import.meta.url));
const dataDir = join(rootDir, "..", ".data");
const sessionPath = join(dataDir, "session.json");
const flightsPath = join(dataDir, "flights.jsonl");

const airport = {
  id: "mkjp",
  name: "Norman Manley International Airport",
  icao: "MKJP",
  city: "Kingston",
  country: "Jamaica",
  runway: "12 / 30",
  runwayLengthM: 2720
};

const aircraft = {
  id: "a320",
  name: "Airbus A320",
  model: "Single-aisle twin-engine airliner",
  cruiseSpeedKt: 447,
  maxTakeoffMassKg: 78000
};

interface SessionRecord {
  callsign: string;
  preferredStart: "gate" | "runway";
  flightsLogged: number;
  lastFlightEvent: string | null;
  updatedAt: string;
}

interface FlightRecord {
  id: string;
  event: "session-start" | "takeoff" | "landing";
  callsign: string;
  airport: string;
  aircraft: string;
  speedKt: number;
  altitudeFt: number;
  createdAt: string;
}

const defaultSession = (): SessionRecord => ({
  callsign: "AIRTRANSIT 01",
  preferredStart: "gate",
  flightsLogged: 0,
  lastFlightEvent: null,
  updatedAt: new Date().toISOString()
});

function ensureStorage() {
  if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });
  if (!existsSync(sessionPath)) writeFileSync(sessionPath, JSON.stringify(defaultSession(), null, 2));
  if (!existsSync(flightsPath)) writeFileSync(flightsPath, "");
}

function readSession(): SessionRecord {
  ensureStorage();
  try {
    return { ...defaultSession(), ...JSON.parse(readFileSync(sessionPath, "utf8")) };
  } catch {
    return defaultSession();
  }
}

function writeSession(session: SessionRecord) {
  ensureStorage();
  session.updatedAt = new Date().toISOString();
  writeFileSync(sessionPath, JSON.stringify(session, null, 2));
}

function readFlights(limit = 12): FlightRecord[] {
  ensureStorage();
  const rows = readFileSync(flightsPath, "utf8").split("\n").filter(Boolean);
  return rows.slice(-Math.max(1, Math.min(limit, 50))).reverse().flatMap((row) => {
    try { return [JSON.parse(row) as FlightRecord]; } catch { return []; }
  });
}

app.use(express.json({ limit: "32kb" }));

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ status: "ok", service: "airtransit-api", timestamp: new Date().toISOString() });
});

app.get("/api/config", (_req: Request, res: Response) => {
  res.json({ airport, aircraft, version: "0.1.0" });
});

app.get("/api/session", (_req: Request, res: Response) => {
  res.json(readSession());
});

app.put("/api/session", (req: Request, res: Response) => {
  const current = readSession();
  const callsign = typeof req.body?.callsign === "string"
    ? req.body.callsign.trim().replace(/[^a-zA-Z0-9 -]/g, "").slice(0, 20)
    : current.callsign;
  const preferredStart = req.body?.preferredStart === "runway" ? "runway" : "gate";
  const next: SessionRecord = {
    ...current,
    callsign: callsign || "AIRTRANSIT 01",
    preferredStart
  };
  writeSession(next);
  res.json(next);
});

app.get("/api/flights", (req: Request, res: Response) => {
  const limit = Number(req.query.limit || 12);
  res.json({ flights: readFlights(Number.isFinite(limit) ? limit : 12) });
});

app.post("/api/flights", (req: Request, res: Response) => {
  const event = req.body?.event;
  if (!["session-start", "takeoff", "landing"].includes(event)) {
    res.status(400).json({ error: "Unsupported flight event." });
    return;
  }
  const session = readSession();
  const entry: FlightRecord = {
    id: randomUUID(),
    event,
    callsign: session.callsign,
    airport: airport.icao,
    aircraft: aircraft.id,
    speedKt: Math.max(0, Number(req.body?.speedKt) || 0),
    altitudeFt: Math.max(0, Number(req.body?.altitudeFt) || 0),
    createdAt: new Date().toISOString()
  };
  ensureStorage();
  appendFileSync(flightsPath, JSON.stringify(entry) + "\n");
  if (event === "landing") session.flightsLogged += 1;
  session.lastFlightEvent = event;
  writeSession(session);
  res.status(201).json({ entry, session });
});

const distDir = join(rootDir, "..", "dist");
if (existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get("*", (_req, res) => res.sendFile(join(distDir, "index.html")));
} else {
  app.get("/", (_req, res) => res.status(200).send("Airtransit API is running. Start the Vite client on port 5173."));
}

app.listen(port, "0.0.0.0", () => {
  ensureStorage();
  console.log("Airtransit API listening on port " + port);
});
