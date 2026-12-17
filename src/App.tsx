import { useCallback, useEffect, useRef, useState } from "react";
import FlightScene, { type FlightSceneHandle, type Telemetry } from "./components/FlightScene";

type ApiConfig = {
  airport: { name: string; code: string; runway: string; region: string };
  aircraft: { name: string; registration: string };
};

const initialTelemetry: Telemetry = {
  speedKnots: 0,
  altitudeFeet: 0,
  heading: 90,
  throttle: 0,
  verticalSpeedFpm: 0,
  status: "PARKED"
};

export default function App() {
  const sceneRef = useRef<FlightSceneHandle>(null);
  const [config, setConfig] = useState<ApiConfig | null>(null);
  const [telemetry, setTelemetry] = useState<Telemetry>(initialTelemetry);
  const [message, setMessage] = useState("Aircraft secured at stand 01.");
  const [busy, setBusy] = useState(false);
  const [apiOnline, setApiOnline] = useState(false);
  const lastBackendStatus = useRef("");

  useEffect(() => {
    fetch("/api/config")
      .then((response) => {
        if (!response.ok) throw new Error("API unavailable");
        return response.json() as Promise<ApiConfig>;
      })
      .then((data) => {
        setConfig(data);
        setApiOnline(true);
      })
      .catch(() => {
        setApiOnline(false);
        setMessage("Simulator API unavailable. Start the full-stack development server.");
      });
  }, []);

  const handleTelemetry = useCallback((next: Telemetry) => {
    setTelemetry(next);
    if (next.status !== lastBackendStatus.current) {
      lastBackendStatus.current = next.status;
      const statusMap = {
        PARKED: "parked-at-gate",
        PUSHBACK: "pushback-requested",
        TAXI: "taxiing",
        AIRBORNE: "airborne"
      } as const;
      void fetch("/api/session/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: statusMap[next.status] })
      }).catch(() => undefined);
    }
  }, []);

  const requestPushback = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch("/api/commands/pushback", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "Pushback request was rejected.");
      sceneRef.current?.requestPushback();
      setMessage("Pushback approved. Jet bridge retracting on pilot request.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not contact the simulator.");
    } finally {
      setBusy(false);
    }
  };

  const resetAircraft = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch("/api/commands/reset", { method: "POST" });
      if (!response.ok) throw new Error("Reset request failed.");
      sceneRef.current?.reset();
      lastBackendStatus.current = "PARKED";
      setTelemetry(initialTelemetry);
      setMessage("Aircraft returned to stand 01. Jet bridge is connected and stationary.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not reset the aircraft.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="sim-shell">
      <FlightScene ref={sceneRef} onTelemetry={handleTelemetry} />

      <header className="topbar">
        <div className="brand-lockup">
          <div className="brand-mark">KC</div>
          <div>
            <div className="brand-name">KINGSTON COASTAL</div>
            <div className="brand-subtitle">FLIGHT SIMULATOR · PHASE 01</div>
          </div>
        </div>
        <div className="topbar-meta">
          <span className={apiOnline ? "connection-dot online" : "connection-dot"} />
          <span>{apiOnline ? "SYSTEM ONLINE" : "CONNECTING"}</span>
          <span className="meta-divider" />
          <span>{config?.airport.code ?? "KCA"}</span>
        </div>
      </header>

      <section className="flight-panel" aria-label="Flight information">
        <div className="panel-kicker">FLIGHT DATA</div>
        <div className="flight-data-grid">
          <div className="data-cell">
            <span className="data-label">AIRSPEED</span>
            <strong>{Math.round(telemetry.speedKnots).toString().padStart(3, "0")}</strong>
            <small>KT</small>
          </div>
          <div className="data-cell">
            <span className="data-label">ALTITUDE</span>
            <strong>{Math.round(telemetry.altitudeFeet).toLocaleString("en-US")}</strong>
            <small>FT</small>
          </div>
          <div className="data-cell">
            <span className="data-label">HEADING</span>
            <strong>{Math.round(telemetry.heading).toString().padStart(3, "0")}</strong>
            <small>°</small>
          </div>
        </div>
        <div className="data-footer">
          <span>VERTICAL SPEED</span>
          <strong>{Math.round(telemetry.verticalSpeedFpm).toLocaleString("en-US")} FPM</strong>
          <span className="footer-divider" />
          <span>THR</span>
          <strong>{Math.round(telemetry.throttle * 100)}%</strong>
        </div>
      </section>

      <section className="airport-panel">
        <div className="airport-panel-top">
          <div>
            <div className="panel-kicker">CURRENT LOCATION</div>
            <div className="airport-name">{config?.airport.name ?? "Kingston Coastal Airport"}</div>
            <div className="airport-detail">STAND 01 <span>·</span> RWY {config?.airport.runway ?? "09 / 27"}</div>
          </div>
          <div className="status-chip">{telemetry.status}</div>
        </div>
        <div className="message-line">{message}</div>
        <div className="button-row">
          <button
            className="primary-action"
            onClick={requestPushback}
            disabled={busy || telemetry.status !== "PARKED" || !apiOnline}
          >
            <span className="action-symbol">↗</span>
            REQUEST PUSHBACK
          </button>
          <button className="secondary-action" onClick={resetAircraft} disabled={busy || !apiOnline}>
            RESET TO GATE
          </button>
        </div>
      </section>

      <footer className="bottom-hint">
        <span>ARROWS <b>·</b> PITCH / BANK</span>
        <span>A / D <b>·</b> YAW</span>
        <span>W / S <b>·</b> THROTTLE</span>
        <span>SPACE <b>·</b> BRAKE</span>
        <span className="hint-right">3D ENVIRONMENT PREVIEW</span>
      </footer>
    </main>
  );
}
