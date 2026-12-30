"""Signs in to the admin page like a person, with the second factor. Run: npm run e2e:admin"""
import os, re, subprocess, sys, time, hmac, hashlib, base64, struct
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); URL = "http://127.0.0.1:%s" % os.environ.get("E2E_PORT", "8099"); SHOTS = os.environ.get("SHOTS", "/tmp")
srv = subprocess.Popen(["node", HERE + "/serve.mjs"], stdout=subprocess.PIPE, text=True); db = srv.stdout.readline().split()[1]; bad = 0
def ok(n, v, x=""):
    global bad; print(("PASS " if v else "FAIL ") + n, x); bad += not v
out = subprocess.check_output(["node", HERE + "/../../scripts/create-admin.js", "Vinoth_A"], text=True, env={**os.environ, "DATABASE_URL": db, "APP_KEY": "e2e-key-e2e-key-e2e-key-e2e-key-e2e!", "PUBLIC_ORIGIN": URL, "ADMIN_PASSWORD": "a long admin password 1"}); key = out.strip().split("\n")[-1]
def code():
    m = hmac.new(base64.b32decode(key), struct.pack(">Q", int(time.time()) // 30), hashlib.sha1).digest(); o = m[19] & 15; return "%06d" % ((struct.unpack(">I", m[o:o + 4])[0] & 0x7fffffff) % 1000000)
subprocess.check_call([os.environ["PG_BIN"] + "/psql", "-qAt", db, "-c", "INSERT INTO gf.users(username,friend_code) VALUES ('Test_Player','TESTCODE')"])
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"]); pg = b.new_page(viewport={"width": 1000, "height": 760}); errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("dialog", lambda d: d.accept("checked by hand"))
        pg.goto(URL + "/admin"); pg.fill("input[type=text]", "Vinoth_A"); pg.fill("input[type=password]", "a long admin password 1"); pg.click("text=Sign in"); pg.wait_for_selector("text=Continue"); ok("password alone is not enough", not pg.is_visible("nav button")); pg.fill("input", code()); pg.click("text=Continue"); pg.wait_for_selector("text=Last 14 days"); pg.screenshot(path=SHOTS + "/a1.png")
        for t in ("Security", "Reports", "Health", "Log", "Players"): pg.locator("nav button", has_text=t).click(); pg.wait_for_timeout(350); ok("page " + t, pg.inner_text("#msg") == "", pg.inner_text("#msg"))
        pg.fill("#out input", "Test"); pg.click("text=Search"); pg.wait_for_timeout(300); pg.click("td button"); pg.wait_for_timeout(300); pg.click("text=Suspend 7 days"); pg.wait_for_timeout(500); ok("suspend works", "suspended" in pg.inner_text("#out")); pg.click("text=End suspension"); pg.wait_for_timeout(500); ok("and can be undone", "active" in pg.inner_text("#out")); pg.locator("nav button", has_text="Log").click(); pg.wait_for_timeout(400); ok("both are in the log", "unsuspend" in pg.inner_text("#out") and "complete" in pg.inner_text("#out")); ok("no page errors", errs == [], errs); b.close()
finally: srv.terminate(); srv.wait(20)
print("%d failed" % bad); sys.exit(1 if bad else 0)
