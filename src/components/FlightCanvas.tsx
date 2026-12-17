import { useEffect, useRef } from "react";
import { FlightSimulator } from "../sim/FlightSimulator";
import type { StartMode, Telemetry } from "../shared/types";

interface FlightCanvasProps {
  startMode: StartMode;
  onTelemetry: (telemetry: Telemetry) => void;
  onFlightEvent: (event: "takeoff" | "landing", telemetry: Telemetry) => void;
  onReady: (simulator: FlightSimulator | null) => void;
  onError: (message: string) => void;
}

export function FlightCanvas({ startMode, onTelemetry, onFlightEvent, onReady, onError }: FlightCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let simulator: FlightSimulator | null = null;
    try {
      simulator = new FlightSimulator(canvas, startMode, onTelemetry, onFlightEvent);
      onReady(simulator);
    } catch (error) {
      console.error("Unable to initialise the Airtransit renderer", error);
      onReady(null);
      onError("The 3D scene could not start. Try reloading the page or using a browser with WebGL enabled.");
    }
    return () => {
      onReady(null);
      simulator?.dispose();
    };
  }, [startMode, onTelemetry, onFlightEvent, onReady, onError]);

  return <canvas ref={canvasRef} className="flight-canvas" aria-label="Airtransit flight simulator 3D scene" />;
}
