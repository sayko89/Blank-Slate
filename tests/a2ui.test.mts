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

test("a2ui içe aktarma: önizleme olur, kimlikler yenilenir, tablo bağları korunur; bozuk dosya tuvale dokunmaz", async () => {
  const { mkdtempSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  process.env.BLANK_STATE_DATA_DIR = mkdtempSync(join(tmpdir(), "bs-a2ui-"));
  const { setStore } = await import("../lib/store");
  const { FileStore } = await import("../lib/store-file");
  setStore(new FileStore());
  const svc = await import("../lib/service");
  const uid = "u_imp";
  const file = toA2UIJsonl(canvases[0]);

  // Önce tuvalde başka bir kutu olsun: içe aktarılan kutular onun altına yerleşmeli ve kimlikler çakışmamalı.
  let st = await svc.chat(uid, "İstanbul hava durumu");
  st = await svc.respondToProposal(uid, st.proposals.at(-1)!.id, "accept");
  const before = st.spec.components.length;

  st = await svc.importA2UI(uid, file, "kafe.a2ui.jsonl");
  assert.equal(st.spec.components.length, before, "onaydan önce kaydedilmez");
  assert.match(st.messages.at(-1)!.text, /Saklayayım mı\?/);
  st = await svc.respondToProposal(uid, st.proposals.at(-1)!.id, "accept");
  assert.equal(st.spec.components.length, before + 7);

  // Aynı dosya ikinci kez: kimlikler yine yeni, bağlar yeni tablolara gider
  st = await svc.importA2UI(uid, file, "kafe.a2ui.jsonl");
  st = await svc.respondToProposal(uid, st.proposals.at(-1)!.id, "accept");
  const ids = st.spec.components.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length, "kimlik çakışması yok");
  const tables = new Set(st.spec.components.filter((c) => c.type === "table").map((c) => c.id));
  for (const c of st.spec.components) if ("tableId" in c.props && c.props.tableId) assert.ok(tables.has(c.props.tableId));
  const weather = st.spec.components.find((c) => c.type === "weather")!;
  for (const c of st.spec.components) if (c !== weather) assert.ok(c.layout!.y >= weather.layout!.y + weather.layout!.h || c.layout!.y < weather.layout!.y || c.layout!.x >= weather.layout!.x + weather.layout!.w || c.layout!.x + c.layout!.w <= weather.layout!.x, "çakışmasız yerleşim");

  // Bozuk ve yabancı katalog
  const count = st.spec.components.length;
  st = await svc.importA2UI(uid, "{bozuk", "bozuk.jsonl");
  assert.match(st.messages.at(-1)!.text, /içe aktaramadım/);
  st = await svc.importA2UI(uid, file.replace(/blankstate-eta\.vercel\.app\/a2ui\/catalog\.json/g, "baska.ornek/c.json"), "yabanci.jsonl");
  assert.match(st.messages.at(-1)!.text, /içe aktaramadım/);
  assert.equal(st.spec.components.length, count);
});
