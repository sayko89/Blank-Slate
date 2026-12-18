import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { applyOps, emptySpec } = await import("../lib/spec");
const { TEMPLATES } = await import("../lib/templates");
const { toA2UI, toA2UIJsonl, fromA2UI, a2uiCatalog, A2UIError, CATALOG_ID } = await import("../lib/a2ui");

const fixed = new Date("2026-12-18T10:00:00+03:00");
const canvases = TEMPLATES.map((t) => applyOps(emptySpec(), [...t.build(fixed), { op: "theme", accent: "mor" } as const]));

test("a2ui: her mesaj v1.0 zarfında, kök 'root', veri @path ile bağlı", () => {
  const msgs = toA2UI(canvases[0], "s1");
  assert.deepEqual(msgs.map((m) => Object.keys(m).filter((k) => k !== "version")[0]), ["createSurface", "updateDataModel", "updateComponents"]);
  for (const m of msgs) assert.equal(m.version, "1.0");
  const comps = (msgs[2] as any).updateComponents.components;
  assert.equal(comps[0].id, "root");
  assert.equal(comps[0].component, "Board");
  const table = comps.find((c: any) => c.component === "DataTable");
  assert.deepEqual(Object.keys(table.rows), ["@path"]);
  const rows = (msgs[1] as any).updateDataModel.value.tables[table.id].rows;
  assert.equal(rows.length, 4, "satırlar bileşende değil veri modelinde");
});

test("a2ui: dışa aktarıp geri okumak tuvali birebir korur (üç şablon, JSONL dahil)", () => {
  for (const spec of canvases) {
    assert.deepEqual(fromA2UI(toA2UI(spec)), spec);
    assert.deepEqual(fromA2UI(toA2UIJsonl(spec)), spec);
  }
});

test("a2ui: güvensiz ya da uyumsuz içerik reddedilir (Z9)", () => {
  const ok = toA2UI(canvases[0]);
  const mutate = (fn: (m: any[]) => void) => { const m = structuredClone(ok) as any[]; fn(m); return m; };
  assert.throws(() => fromA2UI("{bozuk"), A2UIError);
  assert.throws(() => fromA2UI(mutate((m) => { m[0].version = "0.8"; })), A2UIError);
  assert.throws(() => fromA2UI(mutate((m) => { m[0].createSurface.catalogId = "https://baska.ornek/catalog.json"; })), A2UIError);
  assert.throws(() => fromA2UI(mutate((m) => { m[2].updateComponents.components.push({ id: "x", component: "Iframe", src: "https://kotu" }); m[2].updateComponents.components[0].children.push("x"); })), A2UIError);
  // javascript: bağlantısı ve var olmayan tabloya bağlı grafik spec.ts doğrulamasında takılır
  const bad = (comp: any) => mutate((m) => { m[2].updateComponents.components.push(comp); m[2].updateComponents.components[0].children.push(comp.id); });
  assert.throws(() => fromA2UI(bad({ id: "l", component: "LinkCard", title: "x", url: "javascript:alert(1)", note: "" })));
  assert.throws(() => fromA2UI(bad({ id: "g", component: "BarChart", title: "x", table: "yok", labelColumn: "a", valueColumn: "b" })));
});

test("a2ui: katalog v1.0 kurallarına uyar ve yayındaki dosyayla aynı", () => {
  const cat = a2uiCatalog();
  const allowed = new Set(["$schema", "$id", "protocolVersion", "title", "description", "catalogId", "instructions", "metadata", "components", "functions", "$defs"]);
  for (const k of Object.keys(cat)) assert.ok(allowed.has(k), `izinsiz üst anahtar: ${k}`);
  assert.equal(cat.$id, CATALOG_ID);
  assert.equal(cat.catalogId, CATALOG_ID);
  assert.equal(cat.protocolVersion, "1.0");
  for (const [name, schema] of Object.entries(cat.components) as [string, any][]) {
    assert.match(name, /^[A-Z][A-Za-z0-9]*$/);
    assert.notEqual(name, "Surface");
    assert.equal(schema.type, "object");
    assert.equal(schema.properties.component.const, name);
    assert.ok(schema.required.includes("component"));
  }
  const file = JSON.parse(readFileSync(new URL("../public/a2ui/catalog.json", import.meta.url), "utf8"));
  assert.deepEqual(file, JSON.parse(JSON.stringify(cat)), "npm run a2ui:catalog ile yeniden üret");
});
