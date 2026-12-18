import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.BLANK_STATE_DATA_DIR = mkdtempSync(join(tmpdir(), "bs-share-"));
const { setStore } = await import("../lib/store");
const { FileStore } = await import("../lib/store-file");
setStore(new FileStore());
const svc = await import("../lib/service");
const { SupabaseStore } = await import("../lib/store-supabase");

test("paylaşım: bağlantı açılır, yalnızca tuvali gösterir, kapatınca çalışmaz", async () => {
  const uid = "u_share";
  let st = await svc.chat(uid, "Kafe şablonuyla başla");
  st = await svc.respondToProposal(uid, st.proposals.at(-1)!.id, "accept");
  assert.equal(svc.publicState(st).share, null, "varsayılan: paylaşılmıyor");

  st = await svc.setShare(uid, true);
  const token = svc.publicState(st).share!;
  assert.match(token, svc.SHARE_TOKEN);
  assert.equal(svc.publicState(await svc.setShare(uid, true)).share, token, "tekrar açmak bağlantıyı değiştirmez");

  const shared = await svc.getShared(token);
  assert.ok(shared);
  assert.equal(shared.spec.components.length, 6);
  assert.deepEqual(Object.keys(shared).sort(), ["spec", "updatedAt"], "sohbet, geçmiş, kullanıcı kimliği dışarı çıkmaz");

  await svc.setShare(uid, false);
  assert.equal(await svc.getShared(token), null, "kapatılan bağlantı hemen geçersiz");
  st = await svc.setShare(uid, true);
  assert.notEqual(svc.publicState(st).share, token, "yeniden açınca yeni bağlantı");
});

test("paylaşım: geçersiz jeton depoya hiç sorulmaz", async () => {
  for (const t of ["", "kısa", "../../etc/passwd", "a".repeat(100), "AAAAAAAAAAAAAAAAAAAAAAA'--"]) assert.equal(await svc.getShared(t), null);
});

test("paylaşım: Supabase deposu jetonu gizli anahtarla RPC'ye gönderir", async () => {
  let call: any;
  const fake = (async (url: string, init: any) => {
    call = { url, body: JSON.parse(init.body) };
    return new Response("null", { status: 200 });
  }) as typeof fetch;
  const s = new SupabaseStore("https://x.supabase.co", "sb_publishable_test", "gizli", fake);
  assert.equal(await s.findCanvasByShare("AAAAAAAAAAAAAAAAAAAAAAAA"), null);
  assert.match(call.url, /\/rest\/v1\/rpc\/bs_canvas_by_share$/);
  assert.deepEqual(call.body, { p_secret: "gizli", p_token: "AAAAAAAAAAAAAAAAAAAAAAAA" });
});
