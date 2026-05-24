/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      boxShadow: {
        cast: "0 48px 90px rgba(2, 6, 12, 0.72)",
        rim: "0 0 38px rgba(118, 158, 198, 0.18)",
      },
      keyframes: {
        boardFloat: {
          "0%, 100%": { transform: "translate3d(0, 0, 0) rotate(-0.12deg)" },
          "50%": { transform: "translate3d(0, -9px, 0) rotate(0.08deg)" },
        },
        shadowBreath: {
          "0%, 100%": {
            transform: "translateX(-50%) scale(0.97)",
            opacity: "0.5",
          },
          "50%": {
            transform: "translateX(-50%) scale(1.03)",
            opacity: "0.34",
          },
        },
        moteDrift: {
          "0%": { transform: "translate3d(0, 14vh, 0)", opacity: "0" },
          "20%": { opacity: "0.28" },
          "80%": { opacity: "0.16" },
          "100%": { transform: "translate3d(8vw, -108vh, 0)", opacity: "0" },
        },
        auraPulse: {
          "0%, 100%": { opacity: "0.3", transform: "scale(0.99)" },
          "50%": { opacity: "0.46", transform: "scale(1.03)" },
        },
      },
      animation: {
        boardFloat: "boardFloat 9s ease-in-out infinite",
        shadowBreath: "shadowBreath 9s ease-in-out infinite",
        moteDrift: "moteDrift var(--duration) linear infinite",
        auraPulse: "auraPulse 7s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
