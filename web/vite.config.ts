import { defineConfig, loadEnv } from "vite"

export default defineConfig(({ mode }) => {
  const { API_TARGET } = loadEnv(mode, ".", "API_")
  return {
    resolve: { dedupe: ["axios", "@reduxjs/toolkit"] },
    server: {
      fs: { allow: [".", "../shared"] },
      proxy: {
        "/api": { target: API_TARGET || "http://127.0.0.1:8001", changeOrigin: true },
      },
    },
  }
})
