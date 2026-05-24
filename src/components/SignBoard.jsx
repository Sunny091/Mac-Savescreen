import { useEffect, useMemo, useState } from "react";

const FALLBACK_MESSAGE = "Welcome to the village";
const REFRESH_MS = 2500;

function getTextMetrics(message) {
  const lines = message.split(/\r?\n/);
  const longestLine = lines.reduce((max, line) => Math.max(max, line.length), 0);
  const length = message.length;

  if (length > 260 || longestLine > 48 || lines.length > 7) {
    return {
      fontSize: "clamp(1rem, 1.75vw, 2.15rem)",
      lineHeight: 1.38,
      maxWidth: "86%",
    };
  }

  if (length > 150 || longestLine > 34 || lines.length > 4) {
    return {
      fontSize: "clamp(1.2rem, 2.3vw, 3rem)",
      lineHeight: 1.34,
      maxWidth: "84%",
    };
  }

  return {
    fontSize: "clamp(1.55rem, 3.25vw, 4.55rem)",
    lineHeight: 1.2,
    maxWidth: "80%",
  };
}

export default function SignBoard({ messageUrl = "/message.txt" }) {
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
    <div className="signboard-stage group">
      <div className="signboard-shadow" aria-hidden="true" />
      <article className="signboard-shell animate-boardFloat" aria-label="Fantasy message board">
        <div className="rope rope-left" aria-hidden="true" />
        <div className="rope rope-right" aria-hidden="true" />
        <div className="beam beam-top" aria-hidden="true" />
        <div className="beam beam-bottom" aria-hidden="true" />

        <div className="signboard-face">
          <div className="plank plank-one" aria-hidden="true" />
          <div className="plank plank-two" aria-hidden="true" />
          <div className="plank plank-three" aria-hidden="true" />
          <div className="grain grain-a" aria-hidden="true" />
          <div className="grain grain-b" aria-hidden="true" />
          <div className="grain grain-c" aria-hidden="true" />

          <div className="corner-bloom corner-bloom-left" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div className="corner-bloom corner-bloom-right" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div className="vine vine-left" aria-hidden="true" />
          <div className="vine vine-right" aria-hidden="true" />
          <div className="mushroom mushroom-left" aria-hidden="true" />
          <div className="mushroom mushroom-right" aria-hidden="true" />

          <div className="message-panel">
            <p className="message-text" style={textStyle}>
              {message}
            </p>
          </div>
        </div>
      </article>
    </div>
  );
}
