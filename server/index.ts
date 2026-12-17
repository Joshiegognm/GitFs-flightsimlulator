import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const port = Number(process.env.PORT ?? 3001);
const currentDir = path.dirname(fileURLToPath(import.meta.url));

app.use(express.json({ limit: "32kb" }));

const airport = {
  name: "Kingston Coastal Airport",
  code: "KCA",
  region: "Jamaica-inspired coastal prototype",
  runway: "09 / 27",
  runwayLengthMetres: 1800,
  runwayWidthMetres: 45
};

const aircraft = {
  name: "A320-class narrowbody",
  registration: "6Y-SIM",
  manufacturer: "Airbus-style prototype",
  status: "parked-at-gate"
};

type SessionState = {
  status: "parked-at-gate" | "pushback-requested" | "taxiing" | "airborne";
  lastCommand: string;
  lastCommandAt: string | null;
};

let session: SessionState = {
  status: "parked-at-gate",
  lastCommand: "session-created",
  lastCommandAt: null
};

app.get("/api/health", (_request, response) => {
  response.json({ ok: true, service: "kingston-coastal-simulator-api" });
});

app.get("/api/config", (_request, response) => {
  response.json({
    airport,
    aircraft,
    controls: {
      pitch: "Arrow Up / Arrow Down",
      bank: "Arrow Left / Arrow Right",
      yaw: "A / D",
      throttle: "W / S",
      requestPushback: "On-screen button"
    }
  });
});

app.get("/api/session", (_request, response) => {
  response.json({ ...session });
});

app.post("/api/commands/pushback", (_request, response) => {
  if (session.status !== "parked-at-gate") {
    response.status(409).json({
      ok: false,
      message: "Pushback can only be requested while the aircraft is parked at the gate."
    });
    return;
  }

  session = {
    status: "pushback-requested",
    lastCommand: "pushback-requested-by-pilot",
    lastCommandAt: new Date().toISOString()
  };

  response.json({
    ok: true,
    message: "Pushback requested. Jet bridge retraction is now authorised.",
    session
  });
});

app.post("/api/commands/reset", (_request, response) => {
  session = {
    status: "parked-at-gate",
    lastCommand: "aircraft-reset-to-gate",
    lastCommandAt: new Date().toISOString()
  };
  response.json({ ok: true, message: "Aircraft returned to the gate.", session });
});

app.post("/api/session/status", (request, response) => {
  const nextStatus = request.body?.status;
  const allowed = ["parked-at-gate", "pushback-requested", "taxiing", "airborne"];

  if (typeof nextStatus !== "string" || !allowed.includes(nextStatus)) {
    response.status(400).json({ ok: false, message: "Invalid simulator status." });
    return;
  }

  session = {
    ...session,
    status: nextStatus as SessionState["status"]
  };
  response.json({ ok: true, session });
});

const clientDist = path.resolve(currentDir, "../dist");
app.use(express.static(clientDist));
app.get("*", (_request, response, next) => {
  response.sendFile(path.join(clientDist, "index.html"), (error) => {
    if (error) next();
  });
});

app.listen(port, "0.0.0.0", () => {
  console.log("Kingston Coastal API listening on port " + port);
});
