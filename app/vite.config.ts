import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  base: "./", // GitHub Pages 하위 경로(/easylabel/)에서도 동작
  resolve: {
    alias: {
      "@thermoprint/core": r("../vendor/thermoprint/packages/core/src/index.ts"),
      // vendor 코드가 import하는 의존성은 app/node_modules에서 찾게 한다
      fflate: r("./node_modules/fflate"),
    },
  },
  server: { fs: { allow: [".."] } },
});
