"""Plays the real game in Chrome against the local server. Run: npm run e2e"""
import json, os, re, subprocess, sys, time
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); URL = "http://127.0.0.1:%s" % os.environ.get("E2E_PORT", "8099"); SHOTS = os.environ.get("SHOTS", "/tmp")
ways = json.loads(subprocess.check_output(["node", HERE + "/solve.mjs", "0", "7"]))
srv = subprocess.Popen(["node", HERE + "/serve.mjs"], stdout=subprocess.PIPE, text=True); db = srv.stdout.readline().split()[1]
def sql(q): return subprocess.check_output([os.environ["PG_BIN"] + "/psql", "-qAt", db, "-c", "SET search_path=gf", "-c", q], text=True).strip()
fails = []
def ok(name, v, extra=""):
    print(("PASS " if v else "FAIL ") + name, extra)
    if not v: fails.append(name)
# taps are sent as real key presses at the planned physics step
INIT = """window.GF_TEST=true;window.PLAN=[];if(!localStorage.gflip2)localStorage.setItem('gflip2',JSON.stringify({v:2,u:9,g3:0,snd:0,s:[2,1]}));
const R=requestAnimationFrame.bind(window);window.requestAnimationFrame=f=>R(t=>{const g=window.__GF;if(g&&PLAN.length&&GFB.state()==='play'&&Math.round(g.snap().T*120)>=PLAN[0]-1){PLAN.shift();dispatchEvent(new KeyboardEvent('keydown',{code:'Space'}))}f(t)});
addEventListener('DOMContentLoaded',()=>{window.ENDS=[];window.GFB&&GFB.on('end',e=>ENDS.push(e))});"""
def level(pg, n):
    pg.evaluate("document.querySelectorAll('.scr').forEach(e=>e.classList.remove('on'))") ; pg.evaluate("GFB.menu()"); pg.click("#goL"); 
    while pg.locator("#lp").is_enabled(): pg.click("#lp")
    for _ in range(n // 5): pg.click("#ln")
    pg.locator("#lg .cell").nth(n % 5).click()
def until(pg, js, ms):
    # polling, because the page's security policy (rightly) refuses code built from text
    end = time.time() + ms / 1000
    while not pg.evaluate(js):
        if time.time() > end: raise TimeoutError(js)
        pg.wait_for_timeout(50)
def last(pg): return pg.evaluate("(e=>({n:e.n,score:e.score,won:e.won,taps:e.ev.length,k:e.cfg.k}))(ENDS[ENDS.length-1])")
def server_run(name): return sql("SELECT r.score||'|'||r.ticks||'|'||r.won||'|'||r.ranked||'|'||r.board FROM runs r JOIN users u ON u.id=r.user_id WHERE u.username='%s' ORDER BY r.at DESC LIMIT 1" % name).split("|")
def same(pg, name, label):
    for _ in range(40):
        if pg.evaluate("JSON.parse(localStorage.gf_queue||'[]').filter(q=>!q.held).length") == 0: break
        pg.wait_for_timeout(250)
    c, s = last(pg), server_run(name); ok(label + ": server replay = phone", s[:2] == [str(c["score"]), str(c["n"])] and s[4] == c["k"], "phone %s, server %s" % (c, s)); return s
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        cx = b.new_context(viewport={"width": 860, "height": 400}); cx.add_init_script(INIT); pg = cx.new_page(); errs, calls = [], []
        pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "401" not in m.text and "ERR_INTERNET" not in m.text else None); pg.on("request", lambda r: calls.append(r.url) if "/api/" in r.url else None)
        pg.goto(URL); pg.wait_for_timeout(700); ok("nothing is sent before the player chooses", calls == [], calls)
        level(pg, 0); until(pg, "GFB.state()==='dead'", 20000); ok("offline play sends nothing", calls == [], calls); pg.evaluate("GFB.menu()")
        # create an account by typing, spaces included
        pg.click("#goO"); pg.screenshot(path=SHOTS + "/o1.png"); pg.click("text=Create account"); f = pg.locator("#on input"); f.nth(0).fill("Kavi_7"); f.nth(1).click(); pg.keyboard.type("my long pass 42 fe", delay=5); ok("typing works in the form (space, F, E)", f.nth(1).input_value() == "my long pass 42 fe"); pg.locator("#on button", has_text="Create").click()
        pg.wait_for_selector("text=Recovery codes"); pg.screenshot(path=SHOTS + "/o2.png"); pg.click("text=I have saved them"); pg.wait_for_selector("text=Checked by the server"); pg.screenshot(path=SHOTS + "/o3.png"); ok("local progress was kept in the cloud", sql("SELECT data->'s'->>0||(data->>'u') FROM saves") == "29", sql("SELECT data->>'u' FROM saves"))
        # real win on level 1
        won = False
        for t in range(3):
            pg.evaluate("w=>{PLAN=w.slice()}", ways["0"]["taps"]); level(pg, 0); until(pg, "['dead','win'].includes(GFB.state())", 60000); won = last(pg)["won"]
            if won: break
        ok("won level 1 in the browser", won); s = same(pg, "Kavi_7", "win"); ok("the win is ranked", s[2] == "true" and s[3] == "true", s)
        # crash after random taps, with freeze pressed
        pg.wait_for_timeout(1200); pg.evaluate("PLAN=[40,90,160]"); level(pg, 1); pg.wait_for_timeout(300); pg.keyboard.press("KeyF"); until(pg, "GFB.state()==='dead'", 30000); pg.wait_for_timeout(900); pg.evaluate("GFB.menu()"); pg.wait_for_timeout(4500); same(pg, "Kavi_7", "crash with freeze")
        # checkpoint: cut the plan so it crashes after the checkpoint, continue, crash again
        found = False
        for cut in (3, 2):
            pg.evaluate("w=>{PLAN=w.slice()}", ways["7"]["taps"][:cut]); level(pg, 7); until(pg, "['dead','win'].includes(GFB.state())", 60000); pg.wait_for_timeout(1000)
            if pg.is_visible("#cp"):
                held = pg.evaluate("JSON.parse(localStorage.gf_queue||'[]').some(q=>q.held)"); before = sql("SELECT count(*) FROM runs"); pg.click("#cp"); until(pg, "GFB.state()==='dead'", 60000); pg.wait_for_timeout(1000); found = True; ok("a run that may continue is not sent yet", held and before == sql("SELECT count(*) FROM runs")); pg.evaluate("GFB.menu()"); pg.wait_for_timeout(4500); same(pg, "Kavi_7", "checkpoint continue"); break
            pg.evaluate("GFB.menu()")
        ok("checkpoint was reached", found)
        # survival over 1+ stages and daily
        for key, btn in (("survival", "#goV"), ("daily", "#goD")):
            pg.evaluate("GFB.menu()"); pg.click(btn)
            if key == "daily": pg.click("#dplay")
            pg.wait_for_timeout(300); pg.keyboard.press("Space"); until(pg, "GFB.state()==='dead'", 40000); pg.wait_for_timeout(900); pg.evaluate("GFB.menu()"); pg.wait_for_timeout(4500); same(pg, "Kavi_7", key)
        # no internet: play, then come back
        n0 = sql("SELECT count(*) FROM runs"); cx.set_offline(True); level(pg, 0); until(pg, "GFB.state()==='dead'", 30000); pg.wait_for_timeout(900); ok("the game plays without internet", True); pg.evaluate("GFB.menu()"); pg.click("#goO"); pg.wait_for_timeout(500); pg.screenshot(path=SHOTS + "/o4.png"); cx.set_offline(False); pg.evaluate("GFB.menu()"); pg.wait_for_timeout(6500); r = server_run("Kavi_7"); ok("the offline run arrives later, once, not ranked", sql("SELECT count(*) FROM runs") == str(int(n0) + 1) and r[3] == "false", r)
        # every screen
        pg.click("#goO"); pg.wait_for_selector("text=Checked by the server"); 
        for t in ("Leaderboards", "Friends", "Profile", "Messages"):
            pg.locator("#ci_a button", has_text=t).click(); pg.wait_for_timeout(500); pg.screenshot(path=SHOTS + "/s_%s.png" % t); pg.click("#ciBk"); pg.wait_for_timeout(200)
        pg.locator("#ci_a button", has_text="Leaderboards").click(); pg.locator("#ci_a button", has_text="Levels").click(); pg.wait_for_timeout(500); ok("the level board shows the player", "Kavi_7" in pg.inner_text("#on")); pg.click("#ciBk"); pg.locator("#ci_a button", has_text="Profile").click(); pg.locator("#ci_a button", has_text="Devices").click(); pg.wait_for_timeout(400); ok("devices are listed", "this one" in pg.inner_text("#on")); pg.click("#ciBk"); pg.select_option("#on select", "IN-TN"); pg.wait_for_timeout(300); ok("state is saved", sql("SELECT region FROM users WHERE username='Kavi_7'") == "IN-TN")
        # reload keeps the player signed in; a second phone gets the progress
        pg.reload(); pg.wait_for_timeout(1500); pg.click("#goO"); pg.wait_for_timeout(500); ok("still signed in after a reload", "Kavi_7" in pg.inner_text("#on"))
        c2 = b.new_context(viewport={"width": 390, "height": 780}, has_touch=True, is_mobile=True, device_scale_factor=2); q = c2.new_page(); q.on("pageerror", lambda e: errs.append("phone2 " + str(e))); q.goto(URL); q.wait_for_timeout(700); q.locator("#goO").tap(); q.locator("#ci_a button", has_text="Sign in").tap(); q.locator("#on input").nth(0).fill("kavi_7"); q.locator("#on input").nth(1).fill("my long pass 42 fe"); q.screenshot(path=SHOTS + "/o5.png"); q.locator("#on button", has_text="Sign in").tap(); q.wait_for_selector("text=Checked by the server"); ok("a second phone (upright) gets the progress", q.evaluate("GFB.data().u") == 9 and q.evaluate("GFB.data().s[0]") >= 2)
        # sign out, a different player on the same phone does not get the first one's progress
        q.locator("#ci_a button", has_text="Profile").tap(); q.locator("#ci_a button", has_text="Sign out").tap(); q.wait_for_timeout(700); q.locator("#ci_a button", has_text="guest").tap(); q.wait_for_selector("text=Guest accounts"); ok("another player on the same phone starts clean", q.evaluate("GFB.data().u") == 1, q.evaluate("GFB.data().u"))
        q.locator("#ci_a button", has_text="Profile").tap(); q.locator("#ci_a button", has_text="Delete").tap(); q.locator("#on input").fill("DELETE"); q.locator("#on button", has_text="Delete for good").tap(); q.wait_for_timeout(800); ok("guest can delete the account", sql("SELECT count(*) FROM users") == "1")
        ok("no page errors", errs == [], errs[:4]); b.close()
finally: srv.terminate(); srv.wait(20)
print("%d failed" % len(fails)); sys.exit(1 if fails else 0)
