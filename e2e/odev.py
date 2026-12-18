# Ödev senaryosu (Z1–Z9), uçtan uca. Aynı betik iki iş görür:
#   python e2e/odev.py            → hızlı test + ekran görüntüleri (CI)
#   DEMO=1 python e2e/odev.py     → yavaş tempoda, imleçli demo videosu (e2e/video/)
# Önce: npm run build && npm start -- -p 3123
import os, time, glob, shutil
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get("BLANK_STATE_URL", "http://localhost:3123")
S = os.environ.get("SHOTS", "e2e/shots/"); os.makedirs(S, exist_ok=True)
DEMO = os.environ.get("DEMO") == "1"
VID = "e2e/video/"
W, H = 1440, 900

# Videoda imleç görünsün diye sayfaya küçük bir imleç katmanı eklenir (yalnızca demo).
CURSOR = """
addEventListener('DOMContentLoaded', () => {
  const c = document.createElement('div');
  c.id = '__cur';
  c.style.cssText = 'position:fixed;z-index:99999;left:0;top:0;width:22px;height:22px;pointer-events:none;transform:translate(-3px,-2px);transition:transform .05s';
  c.innerHTML = '<svg width="22" height="22" viewBox="0 0 22 22"><path d="M3 2l14 8-6 1.5L8 18z" fill="#111" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  document.body.appendChild(c);
  addEventListener('pointermove', e => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
  addEventListener('pointerdown', () => c.style.transform = 'translate(-3px,-2px) scale(.85)', true);
  addEventListener('pointerup', () => c.style.transform = 'translate(-3px,-2px)', true);
});
"""

def pause(ms):
    if DEMO: time.sleep(ms / 1000)

def layout_of(pg, typ):
    st = pg.request.get(BASE + "/api/canvas").json()
    comps = st.get("spec", st.get("state", {}).get("spec", {})).get("components", [])
    return next(c["layout"] for c in comps if c["type"] == typ)

def wait_layout(pg, typ, old, timeout=6):
    end = time.time() + timeout
    while time.time() < end:
        cur = layout_of(pg, typ)
        if cur != old: return cur
        time.sleep(0.15)
    return layout_of(pg, typ)

def box(pg, label):
    return pg.locator("section.box:not(.is-preview)", has=pg.locator(".box-grip", has_text=label)).first

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": W, "height": H}, **({"record_video_dir": VID, "record_video_size": {"width": W, "height": H}} if DEMO else {}))
    ctx.add_init_script("localStorage.setItem('blankstate:tour-seen', '1')")
    if DEMO: ctx.add_init_script(CURSOR)
    # Hava durumu servisi testte sabit yanıtla taklit edilir: sonuç ağdan bağımsız ve tekrarlanabilir olur.
    def fake_weather(route):
        u = route.request.url
        body = '{"results":[{"name":"İstanbul","latitude":41.01,"longitude":28.95,"country":"Türkiye"}]}' if "geocoding" in u else \
            '{"current":{"temperature_2m":9.4,"weather_code":3,"wind_speed_10m":14.2,"relative_humidity_2m":71},"daily":{"time":["2026-12-18","2026-12-19","2026-12-20"],"temperature_2m_max":[11,12,9],"temperature_2m_min":[6,7,4],"weather_code":[3,61,2]}}'
        route.fulfill(status=200, content_type="application/json", body=body)
    ctx.route("**/*open-meteo.com/**", fake_weather)
    pg = ctx.new_page()
    errors = []
    pg.on("console", lambda m: m.type == "error" and errors.append(m.text))

    def move_to(loc):
        bb = loc.bounding_box()
        pg.mouse.move(bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2, steps=18 if DEMO else 1)
        pause(250)

    def click(loc):
        move_to(loc); loc.click(); pause(500)

    def say(text):
        inp = pg.get_by_label("Mesajın")
        move_to(inp); inp.click()
        if DEMO: inp.press_sequentially(text, delay=45)
        else: inp.fill(text)
        pause(300); pg.keyboard.press("Enter")

    def caption(text):
        # Videoda hangi ödev adımının gösterildiği altta yazar (yalnızca demo).
        if not DEMO: return
        pg.evaluate("""t => { let c = document.getElementById('__cap');
          if (!c) { c = document.createElement('div'); c.id='__cap';
            c.style.cssText='position:fixed;left:24px;bottom:24px;z-index:99998;max-width:560px;padding:12px 16px;border-radius:10px;background:#1d2a44;color:#fff;font:600 17px/1.35 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.25);pointer-events:none';
            document.body.appendChild(c); }
          c.textContent = t; }""", text)
        pause(1600)

    def ask(question):
        d = pg.get_by_role("dialog", name=question)
        d.wait_for(); pause(1400)
        return d

    # Z1 — giriş: hesap oluştur, kullanıcıya ait tuval
    pg.goto(BASE); pg.wait_for_url("**/giris")
    pause(1200)
    click(pg.get_by_role("button", name="Hesap oluştur"))
    for label, val in [("Adın", "Safiye"), ("E-posta", f"demo{int(time.time())}@ornek.com"), ("Şifre", "guclusifre1")]:
        f = pg.get_by_label(label); move_to(f); f.click()
        f.press_sequentially(val, delay=35) if DEMO else f.fill(val)
    click(pg.get_by_role("button", name="Hesap oluştur").last)
    pg.wait_for_url(BASE + "/")

    # Z2 — ilk girişte boş tuval
    pg.get_by_text("Bu tuval boş.").wait_for()
    assert pg.locator("section.box").count() == 0, "ilk tuval boş olmalı"
    caption("Z1–Z2 · Giriş yapıldı, kullanıcıya ait tuval ilk girişte boş")
    pause(1500)
    pg.screenshot(path=S + "z2-bos-tuval.png")

    # Z3 + Z4 — niyetten kutu, önizleme, "Saklayayım mı?" → Evet
    caption("Z3–Z4 · İstek yazılır → kutu önizlenir → “Saklayayım mı?” → Evet")
    say("Final sınavıma geri sayım koy: 15 Ocak 09:00")
    d = ask("Saklayayım mı?")
    expect(pg.locator("section.box.is-preview")).to_have_count(1)
    click(d.get_by_role("button", name="Evet"))
    box(pg, "Geri sayım").wait_for()

    say("Bugünkü yapılacaklarım: rapor yaz, faturayı öde, spora git")
    click(ask("Saklayayım mı?").get_by_role("button", name="Evet"))
    box(pg, "Yapılacaklar").wait_for()

    # Z4 — bir kez "Hayır": önizleme kaybolur, kaydedilmez
    caption("Z4 · Bir kez “Hayır”: önizleme kaybolur, hiçbir şey kaydedilmez")
    say("Seul'de saat kaç, bir saat ekle")
    click(ask("Saklayayım mı?").get_by_role("button", name="Hayır"))
    expect(pg.locator("section.box.is-preview")).to_have_count(0)
    assert box(pg, "Saat").count() == 0, "Hayır denen kutu kalmamalı"
    pause(800)

    caption("Z3 · Üçüncü ve dördüncü kutu")
    say("İstanbul hava durumu")
    click(ask("Saklayayım mı?").get_by_role("button", name="Evet"))
    box(pg, "Hava").wait_for()

    say("Ders notlarım için https://ocw.mit.edu bağlantısını ekle")
    click(ask("Saklayayım mı?").get_by_role("button", name="Evet"))
    box(pg, "Bağlantı").wait_for()
    expect(pg.locator("section.box:not(.is-preview)")).to_have_count(4)
    pause(1500)
    pg.screenshot(path=S + "z3-dort-kutu.png")

    # Z5 — taşı (tutup sürükle) ve boyutlandır (sağ alt köşe)
    caption("Z5 · Kutu başlığından tutup taşınır")
    todo = box(pg, "Yapılacaklar")
    before = layout_of(pg, "checklist")
    colw = float(pg.locator(".board").get_attribute("data-colw"))
    grip = todo.locator(".box-grip").bounding_box()
    gx, gy = grip["x"] + 20, grip["y"] + grip["height"] / 2
    pg.mouse.move(gx, gy, steps=15 if DEMO else 1); pause(400)
    pg.mouse.down(); pg.mouse.move(gx, gy + 200, steps=30 if DEMO else 5); pause(300); pg.mouse.up()
    pause(900)
    moved = wait_layout(pg, "checklist", before)
    assert moved["y"] > before["y"], f"taşınmadı: {before} → {moved}"

    caption("Z5 · Sağ alt köşeden yeniden boyutlandırılır")
    handle = box(pg, "Yapılacaklar").locator(".box-resize").bounding_box()
    hx, hy = handle["x"] + handle["width"] / 2, handle["y"] + handle["height"] / 2
    pg.mouse.move(hx, hy, steps=15 if DEMO else 1); pause(400)
    pg.mouse.down(); pg.mouse.move(hx + colw * 2 + 20, hy + 120, steps=30 if DEMO else 5); pause(300); pg.mouse.up()
    pause(900)
    resized = wait_layout(pg, "checklist", moved)
    assert resized["w"] > moved["w"] and resized["h"] > moved["h"], f"boyut değişmedi: {moved} → {resized}"

    # Z6 — bir kutuyu yeni istekle iyileştir, bir kutuyu sil
    caption("Z6 · Var olan kutu yeni bir istekle iyileştirilir")
    say("Geri sayıma ilerleme çubuğu ekle")
    click(ask("Değişikliği saklayayım mı?").get_by_role("button", name="Evet"))
    box(pg, "Geri sayım").locator(".cd-progress, progress, [role=progressbar]").first.wait_for()

    caption("Z6 · Bir kutu istekle silinir (“Silinsin mi?” → Evet)")
    say("Hava durumunu sil")
    click(ask("Silinsin mi?").get_by_role("button", name="Evet"))
    expect(box(pg, "Hava")).to_have_count(0)
    pause(1200)
    pg.screenshot(path=S + "z6-iyilestir-sil.png")

    # Z7 — yenile: konum ve boyut kalır
    caption("Z7 · Sayfa yenileniyor…")
    pg.reload(); box(pg, "Yapılacaklar").wait_for()
    caption("Z7 · Yenilemeden sonra kutular, konumları ve boyutları yerinde")
    pause(2500)
    after = layout_of(pg, "checklist")
    assert after == resized, f"kalıcı değil: {resized} → {after}"
    expect(pg.locator("section.box")).to_have_count(3)
    pg.screenshot(path=S + "z7-yenile-sonra.png")

    # Z9 — bozuk istek uygulamayı çökertmez, anlaşılır yanıt verir
    if not DEMO:
        r = pg.request.post(BASE + "/api/chat", data="{bozuk", headers={"content-type": "application/json"})
        assert r.status in (400, 422), r.status
        r = pg.request.post(BASE + "/api/canvas/edit", data={"ops": [{"op": "add", "type": "iframe", "props": {}}]})
        assert r.status in (400, 422), r.status

    pause(1500)
    real = [e for e in errors if "favicon" not in e]
    assert not real, real
    ctx.close(); b.close()

if DEMO:
    vids = sorted(glob.glob(VID + "*.webm"), key=os.path.getmtime)
    if vids: shutil.move(vids[-1], VID + "demo.webm")
print("ODEV Z1-Z9 OK" + (" (video: e2e/video/demo.webm)" if DEMO else ""))
