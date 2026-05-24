import SignBoard from "./components/SignBoard.jsx";
import villageBackground from "../assets/fantasy-village-bg.png";

const particles = Array.from({ length: 42 }, (_, index) => ({
  id: index,
  left: `${(index * 19) % 101}%`,
  delay: `${-((index * 1.37) % 18).toFixed(2)}s`,
  duration: `${18 + ((index * 7) % 15)}s`,
  size: `${3 + (index % 4)}px`,
}));

function AmbientParticles() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {particles.map((particle) => (
        <span
          key={particle.id}
          className="absolute bottom-[-12vh] rounded-full bg-amber-100/70 blur-[0.5px] animate-dustDrift"
          style={{
            left: particle.left,
            width: particle.size,
            height: particle.size,
            animationDelay: particle.delay,
            "--duration": particle.duration,
          }}
        />
      ))}
    </div>
  );
}

export default function App() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-[#291c15] text-[#fff7df]">
      <img
        src={villageBackground}
        alt=""
        draggable="false"
        className="absolute inset-0 h-full w-full scale-[1.04] object-cover object-center"
        aria-hidden="true"
      />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(255,239,190,0.18),rgba(53,32,20,0.18)_36%,rgba(31,19,16,0.58)_100%)]" />
      <div className="absolute inset-0 bg-gradient-to-b from-amber-50/20 via-transparent to-[#1f1612]/45" />
      <div className="absolute left-1/2 top-[42%] h-[46vh] w-[66vw] -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-200/20 blur-[110px] animate-lanternGlow" />
      <AmbientParticles />

      <section className="relative z-10 flex min-h-screen items-center justify-center px-5 py-10 sm:px-8 lg:px-12">
        <SignBoard messageUrl="/message.txt" />
      </section>
    </main>
  );
}
