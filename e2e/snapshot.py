# Ekran görüntüsü (snapshot) testi: aynı 4 kutulu tuval her seferinde aynı piksellere çizilmeli.
# Determinizm için: saat sabitlenir, hava servisi taklit edilir, web fontu yerine sistem fontu kullanılır,
# animasyonlar kapatılır. Kutular arayüzden değil API'den, sabit sırayla kurulur.
#   python e2e/snapshot.py            → e2e/baseline/tuval.png ile karşılaştırır (yoksa oluşturur)
#   UPDATE=1 python e2e/snapshot.py   → referans görüntüyü yeniler
import os, sys, time
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BLANK_STATE_URL", "http://localhost:3123")
REF = "e2e/baseline/tuval.png"
OUT = os.environ.get("SHOTS", "e2e/shots/")
os.makedirs(OUT, exist_ok=True); os.makedirs(os.path.dirname(REF), exist_ok=True)
FIXED = "2026-12-18T10:00:00+03:00"
INTENTS = [
    "Final sınavıma geri sayım koy: 15 Ocak 09:00",
    "Bugünkü yapılacaklarım: rapor yaz, faturayı öde, spora git",
    "İstanbul hava durumu",
    "Ders notlarım için https://ocw.mit.edu bağlantısını ekle",
]
WX = {
    "geocoding": '{"results":[{"name":"İstanbul","latitude":41.01,"longitude":28.95,"country":"Türkiye"}]}',
    "forecast": '{"current":{"temperature_2m":9.4,"weather_code":3,"wind_speed_10m":14.2},"daily":{"temperature_2m_max":[11],"temperature_2m_min":[6]}}',
}

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1, reduced_motion="reduce")
    ctx.add_init_script("localStorage.setItem('blankstate:tour-seen', '1')")
    ctx.route("**/*open-meteo.com/**", lambda r: r.fulfill(status=200, content_type="application/json",
              body=WX["geocoding"] if "geocoding" in r.request.url else WX["forecast"]))
    ctx.route("**/fonts.googleapis.com/**", lambda r: r.abort())
    ctx.route("**/fonts.gstatic.com/**", lambda r: r.abort())
    pg = ctx.new_page()
    pg.clock.set_fixed_time(FIXED)

    # Hesap ve kutular (API ile; sırası sabit)
    r = pg.request.post(BASE + "/api/auth/register", data={"name": "Snapshot", "email": f"snap{time.time_ns()}@ornek.com", "password": "guclusifre1"})
    assert r.ok, r.text()
    for m in INTENTS:
        st = pg.request.post(BASE + "/api/chat", data={"message": m}).json()
        pid = [x for x in st["proposals"] if x.get("source") == "intent"][-1]["id"]
        assert pg.request.post(BASE + "/api/proposals", data={"id": pid, "action": "accept"}).ok
    # Bekleyen ek önerileri kapat ki tuvalde yalnızca 4 kutu olsun
    for x in pg.request.get(BASE + "/api/canvas").json()["proposals"]:
        pg.request.post(BASE + "/api/proposals", data={"id": x["id"], "action": "dismiss"})

    pg.goto(BASE)
    pg.locator("section.box").nth(3).wait_for()
    pg.get_by_text("9°").wait_for()
    pg.add_style_tag(content="*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}")
    pg.wait_for_timeout(500)
    board = pg.locator(".board")
    got_path = OUT + "snapshot-tuval.png"
    board.screenshot(path=got_path)
    b.close()

got = Image.open(got_path).convert("RGB")
if os.environ.get("UPDATE") == "1" or not os.path.exists(REF):
    got.save(REF)
    print(f"SNAPSHOT referans oluşturuldu: {REF} ({got.size[0]}x{got.size[1]})")
    sys.exit(0)

ref = Image.open(REF).convert("RGB")
if ref.size != got.size:
    print(f"SNAPSHOT BAŞARISIZ: boyut farklı {ref.size} ≠ {got.size}"); sys.exit(1)
diff = ImageChops.difference(ref, got).convert("L").point(lambda v: 255 if v > 40 else 0)
changed = sum(1 for v in diff.getdata() if v)
ratio = changed / (got.size[0] * got.size[1])
if ratio > 0.005:
    diff.save(OUT + "snapshot-fark.png")
    print(f"SNAPSHOT BAŞARISIZ: piksellerin %{ratio*100:.2f}'i farklı (eşik %0.5). Fark: {OUT}snapshot-fark.png"); sys.exit(1)
print(f"SNAPSHOT OK: farklı piksel oranı %{ratio*100:.3f}")
