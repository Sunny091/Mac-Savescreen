import SignBoard from "./components/SignBoard.jsx";

const motes = Array.from({ length: 16 }, (_, index) => ({
  id: index,
  left: `${(index * 23) % 101}%`,
  delay: `${-((index * 2.11) % 26).toFixed(2)}s`,
  duration: `${30 + ((index * 9) % 22)}s`,
  size: `${1 + (index % 3)}px`,
}));

function AmbientMotes() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {motes.map((mote) => (
        <span
          key={mote.id}
          className="absolute bottom-[-10vh] rounded-full bg-slate-300/30 blur-[0.4px] animate-moteDrift"
          style={{
            left: mote.left,
            width: mote.size,
            height: mote.size,
            animationDelay: mote.delay,
            "--duration": mote.duration,
          }}
        />
      ))}
    </div>
  );
}

export default function App() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-[#070a0f] text-[#c6d1de]">
      {/* cold cinematic depth */}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,#0c131c_0%,#080c12_52%,#05070b_100%)]" />
      {/* overhead key light */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_8%,rgba(120,158,200,0.16),transparent_46%)]" />
      {/* steel aura behind the plaque */}
      <div className="absolute left-1/2 top-[44%] h-[42vh] w-[52vw] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(96,132,172,0.2),transparent_68%)] blur-[120px] animate-auraPulse" />
      <AmbientMotes />

      <section className="relative z-10 flex min-h-screen items-center justify-center px-5 py-10 sm:px-8 lg:px-12">
        <SignBoard messageUrl="/message.txt" />
      </section>

      {/* vignette to darken the edges */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_52%,rgba(3,5,9,0.62)_100%)]" />
    </main>
  );
}
