import { useEffect, useRef } from "react";
import { createDragonStage } from "../dragon/dragonStage.js";

// Transparent WebGL layer that renders the 3D dragon over the DOM plaque.
// Calls onReady(api) once the GLB has loaded so the parent can choreograph it.
export default function DragonStage({ onReady }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const api = createDragonStage(canvasRef.current);
    let disposed = false;
    api.ready
      .then((a) => {
        if (!disposed && onReady) onReady(a);
      })
      .catch((err) => console.error("Dragon GLB failed to load:", err));
    return () => {
      disposed = true;
      api.dispose();
    };
  }, [onReady]);

  return <canvas ref={canvasRef} className="dragon-canvas" />;
}
