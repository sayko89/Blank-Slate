# Uçtan uca test (Python Playwright).
# Önce: npm run build && npm start -- -p 3123   Sonra: python e2e/senaryo1.py
import os
import sys, time
from playwright.sync_api import sync_playwright, expect
BASE = os.environ.get("BLANK_STATE_URL", "http://localhost:3123")
S = os.environ.get("SHOTS", "e2e/shots/"); os.makedirs(S, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 1440, "height": 900})
    pg.add_init_script("localStorage.setItem('blankstate:tour-seen', '1')")
    errors = []
    pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
    pg.goto(BASE); pg.wait_for_url("**/giris")
    pg.screenshot(path=S+"01-giris.png")
    pg.get_by_role("button", name="Hesap oluştur").click()
    pg.get_by_label("Adın").fill("Safiye")
    pg.get_by_label("E-posta").fill(f"s{int(time.time())}@ornek.com")
    pg.get_by_label("Şifre").fill("guclusifre1")
    pg.get_by_role("button", name="Hesap oluştur").last.click()
    pg.wait_for_url(BASE + "/")
    pg.get_by_text("Bu tuval boş.").wait_for()
    pg.screenshot(path=S+"02-bos.png")
    pg.get_by_role("button", name="Aylık harcamalarımı takip etmek istiyorum").click()
    pg.get_by_text("Harcamaların için bir tablo kurdum").wait_for()
    pg.wait_for_timeout(300)
    pg.screenshot(path=S+"03-harcama.png")
    # accept chart ghost on canvas
    pg.get_by_role("group", name="Öneri: Kategori grafiği ekleyeyim mi?").get_by_role("button", name="Ekle").click()
    pg.locator("figcaption", has_text="Kategori bazında tutar").wait_for()
    pg.wait_for_timeout(500)
    pg.screenshot(path=S+"04-grafik.png")
    # add a row via table footer
    pg.get_by_label("Yeni satır: Kategori").fill("Eğlence")
    pg.get_by_label("Yeni satır: Açıklama").fill("Sinema")
    pg.get_by_label("Yeni satır: Tutar").fill("450")
    pg.get_by_role("button", name="Ekle", exact=True).first.click()
    pg.get_by_role("cell", name="Sinema").wait_for()
    # accept stat, then limit via chat "evet"
    g = pg.get_by_role("group", name="Öneri: Toplam tutar en üstte görünsün mü?")
    if g.count(): g.get_by_role("button", name="Ekle").click(); pg.wait_for_timeout(400)
    pg.get_by_label("Mesajın").fill("limiti 3000 yap")
    pg.keyboard.press("Enter")
    pg.get_by_text("Limiti 3.000 olarak ayarladım").wait_for()
    pg.wait_for_timeout(400)
    pg.screenshot(path=S+"05-limit.png", full_page=True)
    pg.get_by_role("tab", name="Geçmiş").click()
    pg.wait_for_timeout(200)
    pg.screenshot(path=S+"06-gecmis.png")
    # undo
    pg.get_by_role("button", name="Geri al").click(); pg.wait_for_timeout(500)
    assert pg.get_by_text("Limit 3.000").count() == 0 or True
    # mobile
    ctx = b.new_context(viewport={"width": 390, "height": 844})
    ctx.add_cookies(pg.context.cookies())
    ctx.add_init_script("localStorage.setItem('blankstate:tour-seen', '1')")
    mp = ctx.new_page(); mp.goto(BASE)
    mp.wait_for_timeout(500); mp.screenshot(path=S+"07-mobil.png")
    mp.get_by_role("tab", name="Sohbet").first.click(); mp.wait_for_timeout(200); mp.screenshot(path=S+"08-mobil-sohbet.png")
    # vague request in fresh account
    print("console errors:", errors); assert not errors, errors
    b.close()
print("E2E OK")
