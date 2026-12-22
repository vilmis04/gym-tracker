import inertia from "@inertiajs/vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import laravel from "laravel-vite-plugin";
import { defineConfig } from "vite";

import { compileMessagesPlugin } from "./scripts/i18n/compile-messages.mts";

export default defineConfig({
  plugins: [
    laravel({
      input: ["resources/css/app.css", "resources/js/app.tsx"],
      refresh: false,
      detectTls: false,
    }),
    compileMessagesPlugin(),
    inertia(),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: { "@": new URL("./resources/js", import.meta.url).pathname },
  },
  server: {
    host: "localhost",
    watch: { ignored: ["**/storage/**"] },
  },
});
