import { useEffect, useState } from "react";

export default function TerminalScreensaver({ message }) {
  const [output, setOutput] = useState("");

  useEffect(() => {
    const characters = Array.from(message || "Awaiting message...");
    const delay = characters.length > 900 ? 4 : characters.length > 420 ? 8 : 16;
    let index = 0;
    setOutput("");
    function type() {
      const next = characters[index++];
      setOutput(current => current + next);
      if (index < characters.length) timer = setTimeout(type, delay);
    }
    let timer = setTimeout(type, 220);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <main className="terminal-screen" aria-label="Terminal screensaver">
      <div className="terminal-window">
        <div className="terminal-prompt" aria-hidden="true">&gt;</div>
        <pre className="terminal-output" style={{ "--line-count": output.split("\n").length }}>
          <span>{output}</span><span className="terminal-cursor" aria-hidden="true" />
        </pre>
      </div>
    </main>
  );
}
