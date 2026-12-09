import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// Libraries that rarely change get their own files, so a new release of the site
// does not make returning visitors download them again.
const VENDOR: [string, RegExp][] = [
  ["react", /node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//],
  ["backend", /node_modules\/(@supabase|@tanstack)\//],
  ["ui", /node_modules\/(@radix-ui|framer-motion|motion-dom|motion-utils|lucide-react)\//],
];

export default defineConfig(() => ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: (id: string) => VENDOR.find(([, re]) => re.test(id.split(String.fromCharCode(92)).join("/")))?.[0],
      },
    },
  },
}));
