// GitHub Pages için tarayıcıda çalışan statik demoyu üretir (out/ klasörü).
// Sunucu route'ları çıkarılır; /api çağrıları tarayıcı içindeki servisle karşılanır.
// Kullanım: BASE_PATH=/Blank-Slate node scripts/build-static.mjs
import { cpSync, rmSync, writeFileSync, existsSync, symlinkSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
import path from "node:path";

const root = process.cwd();
const work = path.join(root, ".static-build");
const basePath = process.env.BASE_PATH ?? "";

rmSync(work, { recursive: true, force: true });
mkdirSync(work);
for (const entry of ["app", "components", "lib", "public", "package.json", "tsconfig.json"]) {
  cpSync(path.join(root, entry), path.join(work, entry), { recursive: true });
}
symlinkSync(path.join(root, "node_modules"), path.join(work, "node_modules"), "dir");
rmSync(path.join(work, "app", "api"), { recursive: true, force: true });
rmSync(path.join(work, "app", "p"), { recursive: true, force: true }); // paylaşım sayfası sunucu ister
writeFileSync(
  path.join(work, "app", "page.tsx"),
  `import StaticHome from "@/components/StaticHome";\nexport default function Home() { return <StaticHome />; }\n`,
);
writeFileSync(
  path.join(work, "next.config.ts"),
  `const config = { output: "export", trailingSlash: true, basePath: ${JSON.stringify(basePath)}, images: { unoptimized: true } };\nexport default config;\n`,
);
execSync("npx next build", {
  cwd: work, stdio: "inherit",
  env: { ...process.env, NEXT_PUBLIC_BLANK_STATE_STATIC: "1", NEXT_PUBLIC_BASE_PATH: basePath, NEXT_TELEMETRY_DISABLED: "1" },
});
rmSync(path.join(root, "out"), { recursive: true, force: true });
cpSync(path.join(work, "out"), path.join(root, "out"), { recursive: true });
writeFileSync(path.join(root, "out", ".nojekyll"), "");
rmSync(work, { recursive: true, force: true });
console.log(`Statik demo hazır: out/ (basePath: "${basePath || "/"}")`);
if (!existsSync(path.join(root, "out", "index.html"))) process.exit(1);
