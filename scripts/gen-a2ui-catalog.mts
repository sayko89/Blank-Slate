// public/a2ui/catalog.json dosyasını lib/a2ui.ts içindeki katalogdan üretir.
import { writeFileSync } from "node:fs";
import { a2uiCatalog } from "../lib/a2ui";
writeFileSync(new URL("../public/a2ui/catalog.json", import.meta.url), JSON.stringify(a2uiCatalog(), null, 2) + "\n");
console.log("public/a2ui/catalog.json yazıldı");
