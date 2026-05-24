import { useEffect, useMemo, useState } from "react";

const FALLBACK_MESSAGE = "Signal acquired";
const REFRESH_MS = 2500;
const DRIPS = Array.from({ length: 22 }, (_, i) => i);

function getTextMetrics(message) {
  const lines = message.split(/\r?\n/);
  const longestLine = lines.reduce((max, line) => Math.max(max, line.length), 0);
  const length = message.length;

  if (length > 260 || longestLine > 48 || lines.length > 7) {
    return {
      fontSize: "clamp(1rem, 1.75vw, 2.15rem)",
      lineHeight: 1.4,
      maxWidth: "88%",
    };
  }

  if (length > 150 || longestLine > 34 || lines.length > 4) {
    return {
      fontSize: "clamp(1.2rem, 2.3vw, 2.9rem)",
      lineHeight: 1.36,
      maxWidth: "86%",
    };
  }

  return {
    fontSize: "clamp(1.5rem, 3.1vw, 4.2rem)",
    lineHeight: 1.22,
    maxWidth: "82%",
  };
}

export default function SignBoard({ messageUrl = "/message.txt", swingRef }) {
  const [message, setMessage] = useState(FALLBACK_MESSAGE);

  useEffect(() => {
    let cancelled = false;

    async function loadMessage() {
      try {
        const response = await fetch(`${messageUrl}?v=${Date.now()}`, {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error(`Unable to load ${messageUrl}`);
        }

        const text = (await response.text()).trim();
        if (!cancelled) {
          setMessage(text || FALLBACK_MESSAGE);
        }
      } catch {
        if (!cancelled) {
          setMessage(FALLBACK_MESSAGE);
        }
      }
    }

    loadMessage();
    const timer = window.setInterval(loadMessage, REFRESH_MS);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [messageUrl]);

  const textStyle = useMemo(() => getTextMetrics(message), [message]);

  return (
    <div className="plaque-stage group">
      <div className="plaque-shadow animate-shadowBreath" aria-hidden="true" />
      <article className="plaque-shell animate-boardFloat" aria-label="Cast-iron message plaque">
        <div className="anchor anchor-left" aria-hidden="true" />
        <div className="anchor anchor-right" aria-hidden="true" />

        {/* everything below the eye-bolts swings as a pendulum */}
        <div className="swing" ref={swingRef}>
          <div className="chain chain-left" aria-hidden="true" />
          <div className="chain chain-right" aria-hidden="true" />
          <div className="heat-glow" aria-hidden="true" />

          <div className="plaque-face">
            <div className="plaque-bevel" aria-hidden="true" />
            <div className="weathering" aria-hidden="true" />
            <div className="heat" aria-hidden="true" />

            <span className="nick nick-top" aria-hidden="true" />
            <span className="nick nick-right" aria-hidden="true" />
            <span className="nick nick-bottom" aria-hidden="true" />
            <span className="gouge" aria-hidden="true" />

            <div className="rivet rivet-tl" aria-hidden="true" />
            <div className="rivet rivet-tr" aria-hidden="true" />
            <div className="rivet rivet-bl" aria-hidden="true" />
            <div className="rivet rivet-br" aria-hidden="true" />

            <div className="message-panel">
              <p className="message-text" style={textStyle}>
                {message}
              </p>
            </div>
          </div>

          {/* molten iron: a glowing pool + drips (outside the face so they
              aren't clipped by it) */}
          <div className="molten-pool" aria-hidden="true" />
          <div className="drips" aria-hidden="true">
            {DRIPS.map((i) => (
              <span
                key={i}
                className="drip"
                style={{ left: `${i * 4.6}%`, "--w": 0.7 + ((i * 7) % 9) / 9 }}
              />
            ))}
          </div>
        </div>
      </article>
    </div>
  );
}
