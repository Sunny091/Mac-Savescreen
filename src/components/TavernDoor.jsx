import { useEffect, useRef } from "react";
import { animateFirelight } from "../firelight.js";
import wide from "../tavern.jpg";
import tall from "../tavern-portrait.jpg";

export default function TavernDoor() {
  const door = useRef(null);
  useEffect(() => {
    const orientation = matchMedia("(orientation: portrait)");
    let image, stop;
    function load() {
      if (image) image.onload = null;
      stop?.();
      image = new Image();
      image.onload = () => {
        stop = animateFirelight(door.current, image, orientation.matches ? "tavern-portrait.jpg" : "tavern.jpg");
      };
      image.src = orientation.matches ? tall : wide;
    }
    load();
    orientation.addEventListener("change", load);
    return () => {
      orientation.removeEventListener("change", load);
      image.onload = null;
      stop?.();
    };
  }, []);
  return <div ref={door} className="door absolute inset-0" aria-hidden="true" />;
}
