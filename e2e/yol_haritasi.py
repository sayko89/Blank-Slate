# Yol haritası özellikleri: sektör şablonu, salt okunur paylaşım bağlantısı, A2UI dışa aktarma.
import os, time, json
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get("BLANK_STATE_URL", "http://localhost:3123")
S = os.environ.get("SHOTS", "e2e/shots/"); os.makedirs(S, exist_ok=True)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
    ctx.add_init_script("localStorage.setItem('blankstate:tour-seen', '1')")
    pg = ctx.new_page()
    errors = []
    pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
    pg.request.post(BASE + "/api/auth/register", data={"name": "Kafe", "email": f"kafe{time.time_ns()}@ornek.com", "password": "guclusifre1"})
    pg.goto(BASE)
    pg.get_by_role("group", name="Sektör şablonları").wait_for()
    pg.screenshot(path=S + "sablonlar-bos-tuval.png")

    # Şablon: önizleme → Evet
    pg.get_by_role("button", name="Kafe Günlük satışlar").click()
    d = pg.get_by_role("dialog", name="Saklayayım mı?"); d.wait_for()
    expect(pg.locator("section.box.is-preview")).to_have_count(6)
    d.get_by_role("button", name="Evet").click()
    expect(pg.locator("section.box:not(.is-preview)")).to_have_count(6)
    pg.wait_for_timeout(600)
    pg.screenshot(path=S + "sablon-kafe.png")

    # Paylaş paneli: bağlantı oluştur
    pg.get_by_role("button", name="Paylaş").click()
    panel = pg.get_by_role("dialog", name="Paylaş ve dışa aktar")
    panel.get_by_role("button", name="Bağlantı oluştur").click()
    link = panel.get_by_label("Paylaşım bağlantısı"); link.wait_for()
    url = link.input_value()
    assert "/p/" in url, url
    pg.screenshot(path=S + "paylas-paneli.png")

    # A2UI indir
    with pg.expect_download() as dl:
        panel.get_by_role("button", name="A2UI dosyasını indir (.jsonl)").click()
    lines = open(dl.value.path(), encoding="utf8").read().strip().splitlines()
    msgs = [json.loads(l) for l in lines]
    assert [m["version"] for m in msgs] == ["1.0"] * 3
    assert "createSurface" in msgs[0] and "updateComponents" in msgs[2]
    assert pg.request.get(BASE + "/a2ui/catalog.json").json()["protocolVersion"] == "1.0"

    # Oturumsuz bir tarayıcıda salt okunur görünüm
    guest = b.new_context(viewport={"width": 1440, "height": 900})
    gp = guest.new_page()
    gp.goto(url)
    expect(gp.locator("section.box")).to_have_count(6)
    assert gp.get_by_text("Salt okunur").count() == 1
    assert gp.locator(".box-tools, .box-resize").count() == 0, "düzenleme araçları görünmemeli"
    assert gp.get_by_label("Mesajın").count() == 0, "sohbet görünmemeli"
    gp.wait_for_timeout(500)
    gp.screenshot(path=S + "paylasilan-tuval.png")

    # Kapat → bağlantı 404
    pg.get_by_role("button", name="Paylaşımı kapat").click()
    panel.get_by_role("button", name="Bağlantı oluştur").wait_for()
    r = gp.goto(url)
    assert r.status == 404, r.status
    real = [e for e in errors if "favicon" not in e and "open-meteo" not in e]
    assert not real, real
    b.close()
print("YOL HARİTASI OK")
