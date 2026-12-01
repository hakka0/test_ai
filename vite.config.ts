import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

const version=JSON.parse(readFileSync(new URL("./package.json",import.meta.url),"utf8")).version;
function readPagesUnitArt() {
  // The practice build uses the original 20 students and two minions.
  const report: { files: { file: string }[] } = JSON.parse(
    readFileSync(new URL("./docs/unit-art/toon-archive-source.json", import.meta.url), "utf8"),
  );
  return report.files.map(({ file: key }) => {
    let relativePath = `students/sheets/${key}`;
    if (key.startsWith("icons/")) relativePath = `students/${key}`;
    if (key.startsWith("minion-")) relativePath = `minions/${key}`;
    const path = `bachess/public/units/${relativePath}`;
    const source = readFileSync(new URL(path, import.meta.url));
    const hash = createHash("sha256").update(source).digest("hex").slice(0, 16);
    const fileName = `assets/${key.slice(0, -4)}-${hash}.png`;
    return { key, fileName, path, source };
  });
}

export default defineConfig(({command, mode}) => {
  const pages = mode === "pages";
  const art = pages ? readPagesUnitArt() : [];
  const unitImages = Object.fromEntries(art.map(({key, fileName, path}) =>
    [key, command === "build" ? fileName : path],
  ));
  return {
    base: pages ? (process.env.PAGES_BASE_PATH || "/test_ai/") : "/",
    define: {
      __APP_VERSION__: JSON.stringify(version),
      __PAGES_UNIT_IMAGES__: JSON.stringify(unitImages),
    },
    plugins: pages ? [{
      name: "pages-unit-images",
      apply: "build",
      generateBundle() {
        for (const {fileName, source} of art) this.emitFile({type: "asset", fileName, source});
      },
    }] : [],
    server: {
      host: "0.0.0.0",
      port: 5173,
      strictPort: true,
      proxy: {
        "/matchmake": "http://127.0.0.1:2567",
        "/health": "http://127.0.0.1:2567",
        "/socket": {
          target: "ws://127.0.0.1:2567",
          ws: true,
          rewrite: (p) => p.replace(/^\/socket/, ""),
        },
      },
    },
    build: { outDir: pages ? "dist-pages" : "dist", chunkSizeWarningLimit: 1600 },
  };
});
