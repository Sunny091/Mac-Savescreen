import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const proxy = Object.fromEntries(
  ["/message", "/version", "/control", "/edit"].map(path => [path, "http://127.0.0.1:8765"]),
);

export default defineConfig({
  plugins: [react()],
  publicDir: false,
  server: { proxy },
  preview: { proxy },
});
