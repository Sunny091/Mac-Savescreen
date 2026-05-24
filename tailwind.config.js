/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      boxShadow: {
        ember: "0 35px 95px rgba(61, 28, 8, 0.52)",
        glow: "0 0 40px rgba(255, 216, 139, 0.35)",
      },
      keyframes: {
        boardFloat: {
          "0%, 100%": { transform: "translate3d(0, 0, 0) rotate(-0.25deg)" },
          "50%": { transform: "translate3d(0, -16px, 0) rotate(0.18deg)" },
        },
        shadowBreath: {
          "0%, 100%": {
            transform: "translateX(-50%) scale(0.96)",
            opacity: "0.36",
          },
          "50%": {
            transform: "translateX(-50%) scale(1.04)",
            opacity: "0.22",
          },
        },
        dustDrift: {
          "0%": { transform: "translate3d(0, 16vh, 0)", opacity: "0" },
          "15%": { opacity: "0.62" },
          "85%": { opacity: "0.34" },
          "100%": { transform: "translate3d(22vw, -112vh, 0)", opacity: "0" },
        },
        lanternGlow: {
          "0%, 100%": { opacity: "0.42", transform: "scale(0.98)" },
          "50%": { opacity: "0.72", transform: "scale(1.05)" },
        },
      },
      animation: {
        boardFloat: "boardFloat 7s ease-in-out infinite",
        shadowBreath: "shadowBreath 7s ease-in-out infinite",
        dustDrift: "dustDrift var(--duration) linear infinite",
        lanternGlow: "lanternGlow 4.8s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
