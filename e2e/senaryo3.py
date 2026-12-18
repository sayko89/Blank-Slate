# Uçtan uca test (Python Playwright).
# Önce: npm run build && npm start -- -p 3123   Sonra: python e2e/senaryo3.py
import os
from playwright.sync_api import sync_playwright
import time
BASE = os.environ.get("BLANK_STATE_URL", "http://localhost:3123"); S = os.environ.get("SHOTS", "e2e/shots/"); os.makedirs(S, exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1440,"height":900})
    pg.add_init_script("localStorage.setItem('blankstate:tour-seen', '1')")
    errs=[]; pg.on("console", lambda m: m.type=="error" and errs.append(m.text))
    pg.goto(BASE+"/giris"); pg.get_by_role("button", name="Hesap oluştur").click()
    pg.get_by_label("Adın").fill("Safiye"); pg.get_by_label("E-posta").fill(f"a{time.time()}@ornek.com"); pg.get_by_label("Şifre").fill("guclusifre1")
    pg.get_by_role("button", name="Hesap oluştur").last.click(); pg.wait_for_url(BASE+"/")
    pg.get_by_text("Bu tuval boş.").wait_for(); pg.wait_for_timeout(300)
    pg.screenshot(path=S+"20-atolye-bos.png")
    pg.screenshot(path=S+"21-atolye-bos-tam.png", full_page=True)
    # disabled tube shows reason
    pg.get_by_role("button", name="Grafik ekle (Önce bir tablo ekle; grafik onun sayılarını çizer.)").click(force=True)
    pg.get_by_text("Önce bir tablo ekle; grafik onun sayılarını çizer.").first.wait_for()
    # add table via tube, fill rows, rename column
    pg.get_by_role("button", name="Tablo ekle", exact=True).click()
    pg.get_by_text("Kayıtlar").first.wait_for()
    for ad, adet in [("Şampuan","12"),("Saç boyası","30"),("Fön kremi","8")]:
        pg.get_by_label("Yeni satır: Ad", exact=True).fill(ad); pg.get_by_label("Yeni satır: Adet").fill(adet)
        pg.get_by_label("Yeni satır: Adet").press("Enter"); pg.get_by_role("cell", name=ad).wait_for()
    pg.get_by_role("button", name="Grafik ekle", exact=True).click(); pg.wait_for_timeout(500)
    pg.get_by_role("radio", name="Mavi").click(); pg.wait_for_timeout(500)
    pg.get_by_role("button", name="+ Sütun ekle").click()
    pg.get_by_label("Yeni sütunun adı").fill("Birim fiyat"); pg.get_by_label("Sütun türü").select_option("number")
    pg.get_by_role("button", name="Sütunu ekle").click(); pg.get_by_text("Birim fiyat").first.wait_for()
    pg.wait_for_timeout(2700)
    pg.screenshot(path=S+"22-atolye-dolu.png", full_page=True)
    pg.get_by_role("button", name="tablo Kayıtlar · 3 satır").first.click() if False else None
    m=b.new_context(viewport={"width":390,"height":844}); m.add_cookies(pg.context.cookies()); m.add_init_script("localStorage.setItem('blankstate:tour-seen', '1')"); mp=m.new_page(); mp.goto(BASE); mp.wait_for_timeout(600)
    mp.screenshot(path=S+"23-mobil.png", full_page=True)
    print("errors", errs); assert not errs, errs; b.close()
print("E2E3 OK")
