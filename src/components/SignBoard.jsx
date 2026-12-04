import { useLayoutEffect, useRef } from "react";
import { fitSign } from "./fitSign.js";

export default function SignBoard({ message }) {
  const board = useRef(null);

  useLayoutEffect(() => {
    const fit = () => {
      board.current?.querySelectorAll(".mount").forEach(fitSign);
    };
    fit();
    document.fonts.ready.then(fit);
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [message]);

  return (
    <article ref={board} aria-label="Tavern sign">
      {["first", "second"].map(side => (
        <div key={side} className={`mount ${side}`} aria-hidden={side === "second"}>
          <div className="sign">
            <div className="timber" />
            <div className="inscription"><p>{message}</p></div>
          </div>
        </div>
      ))}
    </article>
  );
}
