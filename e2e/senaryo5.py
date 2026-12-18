# Uçtan uca test: raftaki tüpü sürükleyip tuvalde belirli bir yere bırakma.
# Önce: npm run build && npm start -- -p 3123   Sonra: python e2e/senaryo5.py
import os, time
from playwright.sync_api import sync_playwright
BASE = os.environ.get("FILIZ_URL", "http://localhost:3123")
S = os.environ.get("SHOTS", "e2e/shots/"); os.makedirs(S, exist_ok=True)

def drag(pg, src, x, y, shot=None):
    b = src.bounding_box()
    pg.mouse.move(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2); pg.mouse.down()
    for i in range(1, 16):
        cx = b["x"] + (x - b["x"]) * i / 15; cy = b["y"] + (y - b["y"]) * i / 15
        pg.mouse.move(cx, cy); pg.wait_for_timeout(15)
    pg.mouse.move(x, y); pg.wait_for_timeout(120)
    if shot: pg.screenshot(path=S + shot)
    pg.mouse.up(); pg.wait_for_timeout(700)

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1440, "height": 900})
    pg.add_init_script("localStorage.setItem('blankstate:tour-seen', '1')")
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
    pg.goto(BASE + "/giris"); pg.get_by_role("button", name="Hesap oluştur").click()
    pg.get_by_label("Adın").fill("Sürükle"); pg.get_by_label("E-posta").fill(f"d{time.time()}@ornek.com"); pg.get_by_label("Şifre").fill("guclusifre1")
    pg.get_by_role("button", name="Hesap oluştur").last.click(); pg.wait_for_url("**/")
    canvas = pg.locator(".canvas").bounding_box()
    # 1) Tabloyu boş tuvalin ortasına sürükle
    drag(pg, pg.get_by_role("button", name="Tablo ekle", exact=True), canvas["x"] + canvas["width"] / 2, canvas["y"] + 200, "surukle-1.png")
    assert pg.locator("table").count() == 1, "tablo bırakılınca oluşmalı"
    # 2) Başlığı tablonun ÜSTÜNE bırak
    t = pg.locator(".canvas table").bounding_box()
    drag(pg, pg.get_by_role("button", name="Başlık ekle", exact=True), canvas["x"] + canvas["width"] / 2, t["y"] - 30, "surukle-2.png")
    order = pg.locator(".canvas > [id^='blk-'] > section").evaluate_all("els => els.map(e => e.getAttribute('aria-label'))")
    assert order[:2] == ["başlık", "tablo"], order
    # 3) Tuvalin dışına bırakılan tüp eklenmez
    drag(pg, pg.get_by_role("button", name="Not ekle", exact=True), 30, 120)
    assert pg.locator(".canvas .note").count() == 0
    # 4) Dokunmak da ekler
    pg.get_by_role("button", name="Not ekle", exact=True).click(); pg.wait_for_timeout(600)
    assert pg.locator(".canvas .note").count() == 1
    pg.screenshot(path=S + "surukle-3.png")
    print("errors", errs); assert not errs, errs; b.close()
print("E2E5 OK")
