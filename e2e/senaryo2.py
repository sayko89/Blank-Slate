# Uçtan uca test (Python Playwright).
# Önce: npm run build && npm start -- -p 3123   Sonra: python e2e/senaryo2.py
import os
from playwright.sync_api import sync_playwright
import time
BASE = os.environ.get("BLANK_STATE_URL", "http://localhost:3123"); S = os.environ.get("SHOTS", "e2e/shots/"); os.makedirs(S, exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1440,"height":900})
    pg.add_init_script("localStorage.setItem('blankstate:tour-seen', '1')")
    errs=[]; pg.on("console", lambda m: m.type=="error" and errs.append(m.text))
    pg.goto(BASE+"/giris"); pg.get_by_role("button", name="Hesap oluştur").click()
    pg.get_by_label("Adın").fill("Kuaför"); pg.get_by_label("E-posta").fill(f"k{time.time()}@ornek.com"); pg.get_by_label("Şifre").fill("guclusifre1")
    pg.get_by_role("button", name="Hesap oluştur").last.click(); pg.wait_for_url(BASE+"/")
    # vague
    pg.get_by_label("Mesajın").fill("kedimin mama düzeni"); pg.keyboard.press("Enter")
    pg.get_by_text("Bunu en iyi hangi biçimde tutarız?").wait_for(); pg.wait_for_timeout(200)
    pg.screenshot(path=S+"09-belirsiz.png")
    pg.get_by_role("group", name="Öneri: Satır satır bir tablo mu?").get_by_role("button", name="Ekle").click()
    pg.get_by_role("heading").first.wait_for(timeout=3000) if False else pg.wait_for_timeout(600)
    assert pg.get_by_text("kedimin mama düzeni").count() >= 2
    # undo twice back to empty, then randevu
    pg.get_by_role("button", name="Geri al").click(); pg.wait_for_timeout(500)
    assert pg.get_by_text("Bu tuval boş.").count()==1, "undo should return to empty"
    pg.get_by_role("button", name="Kuaför salonumun randevularını yönetmek istiyorum").click()
    pg.get_by_text("Randevuların için bir defter kurdum").wait_for()
    pg.get_by_role("group", name="Öneri: Hızlı kayıt formu ekleyelim mi?").get_by_role("button", name="Ekle").click()
    pg.get_by_role("button", name="Ekle", exact=True).first.wait_for()
    form = pg.locator("form.form-card")
    form.get_by_label("Müşteri").fill("Selin Y."); form.get_by_label("Saat").fill("16:00"); form.get_by_label("Hizmet").fill("Fön"); form.get_by_label("Ücret").fill("350")
    form.get_by_role("button").click()
    pg.get_by_role("cell", name="Selin Y.").wait_for()
    # dismiss twice-type to test learning: dismiss chart
    g=pg.get_by_role("group", name="Öneri: Hizmet grafiği ekleyeyim mi?")
    if g.count(): g.get_by_role("button", name="Geç").click(); pg.wait_for_timeout(400)
    pg.screenshot(path=S+"10-randevu.png", full_page=True)
    print("errors", errs); assert not errs, errs; b.close()
print("E2E2 OK")
