import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from 'node:fs';

export default defineConfig({
  plugins: [react()],
  server: {
  host: 'localhost',
  port: 5173,
  https: {
    key: readFileSync(
      new URL('../certs/localhost-key.pem', import.meta.url)
    ),
    cert: readFileSync(
      new URL('../certs/localhost.pem', import.meta.url)
    )
  }
}
});
