import { useEffect, useState } from "react";
import SignBoard from "./components/SignBoard.jsx";
import TavernDoor from "./components/TavernDoor.jsx";
import TerminalScreensaver from "./components/TerminalScreensaver.jsx";

export default function App() {
  const [message, setMessage] = useState("");
  const [mode, setMode] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function refresh() {
      const options = { cache: "no-store", signal: controller.signal };
      try {
        const [text, version] = await Promise.all([
          fetch("/message.txt", options),
          fetch("/version", options),
        ]);
        if (version.ok) setMode((await version.text()).trim());
        else setMode(current => current ?? "dragon");
        if (text.ok) setMessage((await text.text()).replace(/\r\n?/g, "\n").trimEnd());
      } catch {
        // Keep the last inscription while the local server reconnects.
        setMode(current => current ?? "dragon");
      }
      if (!controller.signal.aborted) timer = setTimeout(refresh, 2000);
    }
    refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, []);

  if (!mode) return null;
  if (mode === "terminal") return <TerminalScreensaver message={message} />;

  return (
    <main className="tavern relative h-screen overflow-hidden">
      <TavernDoor />
      <SignBoard message={message} />
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {Array.from({ length: 34 }, (_, i) => (
          <i key={i} className="ember" style={{
            left: ((i * 37) % 100) + "%",
            animationDelay: -(i * 3.7) + "s",
            animationDuration: (16 + i % 11) + "s",
          }} />
        ))}
      </div>
    </main>
  );
}
