# Uçtan uca test: ilk girişte "Nasıl çalışır?" simülasyonu baştan sona oynar ve kullanıcının tuvali boş kalır.
# Önce: npm run build && npm start -- -p 3123   Sonra: python e2e/senaryo4.py
import os, time
from playwright.sync_api import sync_playwright
BASE = os.environ.get("BLANK_STATE_URL", "http://localhost:3123")
S = os.environ.get("SHOTS", "e2e/shots/"); os.makedirs(S, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1440, "height": 900})
    errs = []; pg.on("console", lambda m: m.type == "error" and errs.append(m.text)); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE + "/giris"); pg.get_by_role("button", name="Hesap oluştur").click()
    pg.get_by_label("Adın").fill("Tur"); pg.get_by_label("E-posta").fill(f"t{time.time()}@ornek.com"); pg.get_by_label("Şifre").fill("guclusifre1")
    pg.get_by_role("button", name="Hesap oluştur").last.click(); pg.wait_for_url("**/")
    pg.get_by_text("Bu senin tuvalin").wait_for(timeout=10000); pg.screenshot(path=S + "tur-1-tuval.png")
    pg.get_by_text("Ne istediğini yaz").wait_for(timeout=15000); pg.wait_for_timeout(1500); pg.screenshot(path=S + "tur-2-yaz.png")
    pg.get_by_text("Kurşun kalemle çizilenler öneri").wait_for(timeout=20000); pg.wait_for_timeout(1200); pg.screenshot(path=S + "tur-4-oneri.png")
    pg.get_by_text("Raftan kendin de ekleyebilirsin").wait_for(timeout=20000); pg.wait_for_timeout(1400); pg.screenshot(path=S + "tur-6-raf.png")
    pg.get_by_text("Rengini paletten seç").wait_for(timeout=20000); pg.wait_for_timeout(1400); pg.screenshot(path=S + "tur-7-palet.png")
    pg.get_by_text("Sıra sende").wait_for(timeout=20000); pg.screenshot(path=S + "tur-9-son.png")
    pg.get_by_role("button", name="Başla").click(); pg.wait_for_timeout(400)
    assert pg.get_by_text("Bu tuval boş.").count() == 1, "tur bitince kullanıcının tuvali boş kalmalı"
    pg.reload(); pg.wait_for_timeout(1500)
    assert pg.get_by_text("Bu senin tuvalin").count() == 0, "tur bir kez izlendikten sonra kendiliğinden başlamamalı"
    print("errors", errs); assert not errs, errs; b.close()
print("E2E4 OK")
