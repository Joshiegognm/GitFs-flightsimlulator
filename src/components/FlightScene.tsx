import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { createFlightWorld } from "../scene/createFlightWorld";
import type { FlightWorld } from "../scene/createFlightWorld";

export type Telemetry = {
  speedKnots: number;
  altitudeFeet: number;
  heading: number;
  throttle: number;
  verticalSpeedFpm: number;
  status: "PARKED" | "PUSHBACK" | "TAXI" | "AIRBORNE";
};

export type FlightSceneHandle = {
  requestPushback: () => void;
  reset: () => void;
};

type Props = {
  onTelemetry: (telemetry: Telemetry) => void;
};

const FlightScene = forwardRef<FlightSceneHandle, Props>(function FlightScene(
  { onTelemetry },
  forwardedRef
) {
  const mountRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<FlightWorld | null>(null);
  const telemetryRef = useRef(onTelemetry);
  telemetryRef.current = onTelemetry;

  useImperativeHandle(forwardedRef, () => ({
    requestPushback: () => worldRef.current?.requestPushback(),
    reset: () => worldRef.current?.reset()
  }), []);

  useEffect(() => {
    if (!mountRef.current) return;
    const world = createFlightWorld(mountRef.current, (data) => telemetryRef.current(data));
    worldRef.current = world;

    return () => {
      world.dispose();
      worldRef.current = null;
    };
  }, []);

  return <div className="scene-mount" ref={mountRef} aria-label="Interactive 3D airport and flight simulator" />;
});

export default FlightScene;
