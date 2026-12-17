import { useCallback, useEffect, useRef, useState } from "react";
import { FlightCanvas } from "./components/FlightCanvas";
import { FlightSimulator } from "./sim/FlightSimulator";
import type { AirportConfig, AircraftConfig, PilotSession, StartMode, Telemetry } from "./shared/types";

const fallbackAirport: AirportConfig = {
  id: "mkjp",
  name: "Norman Manley International Airport",
  icao: "MKJP",
  city: "Kingston",
  country: "Jamaica",
  runway: "12 / 30",
  runwayLengthM: 2720
};

const fallbackAircraft: AircraftConfig = {
  id: "a320",
  name: "Airbus A320",
  model: "Single-aisle twin-engine airliner",
  cruiseSpeedKt: 447,
  maxTakeoffMassKg: 78000
};

const emptyTelemetry: Telemetry = {
  speedKt: 0,
  altitudeFt: 0,
  verticalSpeedFpm: 0,
  heading: 0,
  throttle: 0,
  onGround: true,
  phase: "PARKED",
  gateAvailable: false,
  bridgeDeployed: false,
  cameraMode: "chase",
  gearDown: true
};

type ApiStatus = "checking" | "online" | "offline";

export default function App() {
  const [airport, setAirport] = useState(fallbackAirport);
  const [aircraft, setAircraft] = useState(fallbackAircraft);
  const [callsign, setCallsign] = useState("AIRTRANSIT 01");
  const [preferredStart, setPreferredStart] = useState<StartMode>("gate");
  const [apiStatus, setApiStatus] = useState<ApiStatus>("checking");
  const [flightsLogged, setFlightsLogged] = useState(0);
  const [started, setStarted] = useState(false);
  const [telemetry, setTelemetry] = useState(emptyTelemetry);
  const [braking, setBraking] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const simulatorRef = useRef<FlightSimulator | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/config").then((response) => {
        if (!response.ok) throw new Error("Configuration endpoint unavailable");
        return response.json();
      }),
      fetch("/api/session").then((response) => {
        if (!response.ok) throw new Error("Session endpoint unavailable");
        return response.json();
      })
    ]).then(([config, session]) => {
      if (!active) return;
      if (config.airport) setAirport(config.airport);
      if (config.aircraft) setAircraft(config.aircraft);
      if (session.callsign) setCallsign(session.callsign);
      if (session.preferredStart === "runway" || session.preferredStart === "gate") {
        setPreferredStart(session.preferredStart);
      }
      setFlightsLogged(Number(session.flightsLogged) || 0);
      setApiStatus("online");
    }).catch(() => {
      if (active) setApiStatus("offline");
    });
    return () => { active = false; };
  }, []);

  const handleTelemetry = useCallback((next: Telemetry) => {
    setTelemetry(next);
  }, []);

  const handleSimulatorReady = useCallback((simulator: FlightSimulator | null) => {
    simulatorRef.current = simulator;
  }, []);

  const handleFlightEvent = useCallback((event: "takeoff" | "landing", current: Telemetry) => {
    fetch("/api/flights", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event,
        speedKt: current.speedKt,
        altitudeFt: current.altitudeFt
      })
    }).then((response) => {
      if (!response.ok) throw new Error("Flight log could not be saved");
      if (event === "landing") setFlightsLogged((count) => count + 1);
    }).catch(() => setApiStatus("offline"));
  }, []);

  const startFlight = async () => {
    setErrorMessage("");
    try {
      const response = await fetch("/api/session", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callsign, preferredStart })
      });
      if (!response.ok) throw new Error("Session could not be saved");
      setApiStatus("online");
      await fetch("/api/flights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: "session-start", speedKt: 0, altitudeFt: 0 })
      });
    } catch {
      setApiStatus("offline");
    }
    setStarted(true);
  };

  const requestBridge = () => {
    const accepted = simulatorRef.current?.requestGate() ?? false;
    if (accepted && simulatorRef.current) {
      setTelemetry(simulatorRef.current.snapshot());
    }
  };

  const changeThrottle = (value: number) => {
    simulatorRef.current?.setThrottle(value);
    setTelemetry((current) => ({ ...current, throttle: value }));
  };

  const toggleBrake = () => {
    const next = !braking;
    setBraking(next);
    simulatorRef.current?.setBraking(next);
  };

  const toggleCamera = () => {
    simulatorRef.current?.toggleCamera();
    if (simulatorRef.current) setTelemetry(simulatorRef.current.snapshot());
  };

  const toggleFullscreen = () => {
    const target = document.querySelector(".sim-stage");
    if (!document.fullscreenElement && target instanceof HTMLElement) {
      void target.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  };

  if (!started) {
    return (
      <main className="launch-screen">
        <div className="launch-background">
          <div className="launch-sun" />
          <div className="launch-horizon" />
          <div className="launch-runway" />
          <div className="launch-aircraft-mark">A</div>
        </div>
        <header className="launch-header">
          <div className="brand-lockup">
            <div className="brand-mark">A</div>
            <div>
              <div className="brand-name">AIRTRANSIT</div>
              <div className="brand-subtitle">FLIGHT SIMULATOR</div>
            </div>
          </div>
          <div className="version-label"><span className="status-dot" /> EARLY ACCESS · 0.1.0</div>
        </header>

        <section className="launch-content">
          <div className="eyebrow"><span className="eyebrow-line" /> THE WORLD, FROM THE FLIGHT DECK</div>
          <h1>Fly the island.<br /><span>Feel the detail.</span></h1>
          <p className="launch-copy">
            A focused first chapter: one coastal airport, one aircraft, handcrafted ground scenery and a flight model built to grow.
          </p>

          <div className="airport-card">
            <div className="airport-card-top">
              <div className="airport-icon"><span className="material-glyph">✈</span></div>
              <div className="airport-meta">
                <span className="card-kicker">SELECTED AIRPORT</span>
                <strong>{airport.name}</strong>
                <span>{airport.city}, {airport.country}</span>
              </div>
              <div className="airport-code">{airport.icao}</div>
            </div>
            <div className="airport-details">
              <div><span>RUNWAY</span><strong>{airport.runway}</strong></div>
              <div><span>LENGTH</span><strong>{airport.runwayLengthM.toLocaleString()} M</strong></div>
              <div><span>ENVIRONMENT</span><strong>COASTAL / TROPICAL</strong></div>
            </div>
          </div>

          <div className="start-block">
            <div className="section-label">START POSITION</div>
            <div className="start-options">
              <button className={preferredStart === "gate" ? "start-option selected" : "start-option"} onClick={() => setPreferredStart("gate")}>
                <span className="option-icon">▤</span>
                <span className="option-copy"><strong>Gate stand</strong><small>Cold start · terminal apron</small></span>
                <span className="option-check">{preferredStart === "gate" ? "✓" : ""}</span>
              </button>
              <button className={preferredStart === "runway" ? "start-option selected" : "start-option"} onClick={() => setPreferredStart("runway")}>
                <span className="option-icon">⌁</span>
                <span className="option-copy"><strong>Runway</strong><small>Ready for takeoff · runway 12</small></span>
                <span className="option-check">{preferredStart === "runway" ? "✓" : ""}</span>
              </button>
            </div>
          </div>

          <label className="callsign-field">
            <span className="section-label">PILOT CALLSIGN</span>
            <input maxLength={20} value={callsign} onChange={(event) => setCallsign(event.target.value)} placeholder="AIRTRANSIT 01" />
          </label>

          <button className="launch-button" onClick={() => void startFlight()}>
            <span>ENTER FLIGHT</span><span className="launch-arrow">↗</span>
          </button>
          <div className="launch-footnote">
            <span className={apiStatus === "online" ? "status-dot" : "status-dot muted"} />
            {apiStatus === "checking" ? "CONNECTING TO FLIGHT SERVICES" : apiStatus === "online" ? "FLIGHT SERVICES ONLINE" : "LOCAL FLIGHT MODE · SESSION API OFFLINE"}
          </div>
        </section>

        <footer className="launch-footer">
          <span>ONE AIRPORT. ONE AIRCRAFT. A WORLD OF DETAIL.</span>
          <span>BUILT FOR AIRTRANSIT</span>
        </footer>
      </main>
    );
  }

  return (
    <main className="sim-stage">
      <FlightCanvas
        startMode={preferredStart}
        onTelemetry={handleTelemetry}
        onFlightEvent={handleFlightEvent}
        onReady={handleSimulatorReady}
        onError={setErrorMessage}
      />
      <div className="scene-vignette" />

      <header className="sim-topbar">
        <div className="sim-brand">
          <div className="brand-mark small">A</div>
          <div><strong>AIRTRANSIT</strong><span>FLIGHT SIMULATOR</span></div>
        </div>
        <div className="sim-location">
          <span className="location-tag">{airport.icao}</span>
          <span>{airport.name}</span>
          <i />
          <span>{airport.city}, {airport.country}</span>
        </div>
        <div className="topbar-actions">
          <span className="api-indicator"><i className={apiStatus === "online" ? "status-dot" : "status-dot muted"} /> {apiStatus === "online" ? "SYNCED" : "LOCAL"}</span>
          <button className="icon-button" title="Toggle cinematic camera (C)" onClick={toggleCamera}>◉</button>
          <button className="icon-button" title="Fullscreen" onClick={toggleFullscreen}>⛶</button>
        </div>
      </header>

      <div className="flight-info-card">
        <div className="flight-info-heading"><span>FLIGHT STATUS</span><b className={telemetry.onGround ? "phase-ground" : "phase-air"}>{telemetry.phase}</b></div>
        <div className="telemetry-grid">
          <div className="telemetry-cell"><span>IAS</span><strong>{Math.round(telemetry.speedKt).toString().padStart(3, "0")}</strong><small>KT</small></div>
          <div className="telemetry-cell"><span>ALT</span><strong>{Math.round(telemetry.altitudeFt).toLocaleString()}</strong><small>FT</small></div>
          <div className="telemetry-cell"><span>HDG</span><strong>{Math.round(telemetry.heading).toString().padStart(3, "0")}</strong><small>°</small></div>
          <div className="telemetry-cell"><span>V/S</span><strong className={telemetry.verticalSpeedFpm >= 0 ? "positive" : "negative"}>{Math.round(telemetry.verticalSpeedFpm).toLocaleString()}</strong><small>FPM</small></div>
        </div>
        <div className="callsign-readout"><span>FLIGHT</span><strong>{callsign.trim() || "AIRTRANSIT 01"}</strong><span className="aircraft-type">{aircraft.name.toUpperCase()}</span></div>
      </div>

      <div className="left-lower-stack">
        <div className="control-card">
          <div className="panel-title">FLIGHT CONTROLS <span>KEYBOARD</span></div>
          <div className="key-row"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><span>Pitch & bank</span></div>
          <div className="key-row"><kbd>Q</kbd><kbd>E</kbd><span>Rudder / turn</span></div>
          <div className="key-row"><kbd>SHIFT</kbd><kbd>CTRL</kbd><span>Throttle up / down</span></div>
          <div className="key-row"><kbd>SPACE</kbd><span>Wheel brakes</span></div>
          <div className="key-row"><kbd>C</kbd><span>Camera · scroll to zoom</span></div>
        </div>
        <div className="flight-count"><span className="flight-count-icon">↗</span><div><small>COMPLETED FLIGHTS</small><strong>{flightsLogged.toString().padStart(2, "0")}</strong></div></div>
      </div>

      <div className="bottom-controls">
        <div className="throttle-control">
          <div className="throttle-heading"><span>THROTTLE</span><strong>{Math.round(telemetry.throttle)}<small>%</small></strong></div>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={Math.round(telemetry.throttle)}
            onChange={(event) => changeThrottle(Number(event.target.value))}
            aria-label="Engine throttle"
          />
          <div className="throttle-labels"><span>IDLE</span><span>TAKEOFF POWER</span></div>
        </div>
        <button className={braking ? "brake-button active" : "brake-button"} onClick={toggleBrake}>
          <span className="brake-indicator" /> {braking ? "BRAKES SET" : "PARKING BRAKE"}
        </button>
        <button className="gate-button" disabled={!telemetry.gateAvailable} onClick={requestBridge}>
          <span className="gate-button-icon">⇄</span>
          <span><strong>{telemetry.bridgeDeployed ? "RETRACT JET BRIDGE" : "REQUEST JET BRIDGE"}</strong><small>{telemetry.gateAvailable ? "USER-CONTROLLED GATE EQUIPMENT" : "PARK AT STAND 01 TO ENABLE"}</small></span>
          <span className="gate-button-arrow">→</span>
        </button>
      </div>

      <div className="sim-footer">
        <span><i className="status-dot" /> SIMULATION RUNNING</span>
        <span>{airport.icao} <b>·</b> {aircraft.id.toUpperCase()} <b>·</b> {callsign.toUpperCase()}</span>
      </div>
      {errorMessage && <div className="error-toast">{errorMessage}</div>}
    </main>
  );
}
