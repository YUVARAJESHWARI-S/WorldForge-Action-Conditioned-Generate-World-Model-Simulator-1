"""Drive the real app in headless Chrome with real key and mouse events and check what happens.

usage: python tools/playtest.py [env ...]      (after: npm run build && npm start)
Software rendering is slow, so durations are simulated seconds, not wall-clock seconds.
"""
import os, sys, math, time
from playwright.sync_api import sync_playwright
BASE = os.environ.get("BASE", "http://localhost:8787")
envs = sys.argv[1:] or ["industrial", "nature", "city", "desert"]
fails = 0
def check(name, ok, info=""):
    global fails; fails += not ok; print(("  ok    " if ok else "  FAIL  ") + name, info)
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox"])
    for env in envs:
        pg = b.new_page(viewport={"width": 260, "height": 150}); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:300])); pg.on("console", lambda m: m.type == "error" and errs.append(m.text[:600]))
        pg.goto(f"{BASE}/?env={env}&quality=low&time=13"); print(env)
        J = lambda s: pg.evaluate(s)
        pg.wait_for_function("window.worldforge?.store.getState().phase === 'playing'", timeout=200000, polling=250)
        J("worldforge.store.getState().setSetting({motionBlur:false}); worldforge.runtime.keepAlive = true")
        R = "worldforge.runtime"; S = "worldforge.store.getState()"
        T = "worldforge.runtime.clock"
        def sim(sec):
            t0 = J(T); pg.wait_for_function(f"{T} >= {t0 + sec}", timeout=180000, polling=30)
        pos = lambda: J(f"[{R}.pos.x,{R}.pos.y,{R}.pos.z]")
        d = lambda a, c: math.hypot(a[0] - c[0], a[2] - c[2])
        sim(.5); a = pos(); check("stands on the ground", J(f"{R}.grounded") and abs(a[1] - J(f"{R}.world.field.at({a[0]},{a[2]})")) < .7, [round(v, 2) for v in a])
        yaw = J(f"{R}.yaw"); pg.keyboard.down("w"); sim(1.5); pg.keyboard.up("w"); c = pos()
        fwd = (c[0] - a[0]) * -math.sin(yaw) + (c[2] - a[2]) * -math.cos(yaw); check("W walks forward", 2 < fwd < 5, "%.2f m in 1.5 s" % fwd)
        sim(.5); a = pos(); pg.keyboard.down("d"); sim(.8); pg.keyboard.up("d"); c = pos(); side = (c[0] - a[0]) * math.cos(yaw) - (c[2] - a[2]) * math.sin(yaw); check("D strafes right", side > .8, "%.2f m" % side)
        pg.keyboard.down("a"); sim(.8); pg.keyboard.up("a"); e = pos(); check("A strafes left", d(e, c) > .8)
        sim(.4); a = pos(); pg.keyboard.down("s"); sim(.8); pg.keyboard.up("s"); c = pos(); check("S walks back", (c[0] - a[0]) * -math.sin(yaw) + (c[2] - a[2]) * -math.cos(yaw) < -.6)
        pg.keyboard.down("Shift"); pg.keyboard.down("w"); sim(.7); v = J(f"{R}.speed"); pg.keyboard.up("w"); pg.keyboard.up("Shift"); check("Shift sprints", v > 4.5, "%.1f m/s" % v)
        sim(.7); y0 = pos()[1]; J("window.top_ = -1e9; (function f(){ window.top_ = Math.max(window.top_, worldforge.runtime.pos.y); requestAnimationFrame(f) })()"); pg.keyboard.press("Space", delay=60); sim(1.4); h = J("top_") - y0; check("Space jumps and gravity lands", .3 < h < 1.4 and J(f"{R}.grounded"), "%.2f m" % h)
        # mouse look through the drag fallback (headless Chrome has no pointer to lock)
        y1, p1 = J(f"{R}.yaw"), J(f"{R}.pitch"); J("document.dispatchEvent(Object.assign(new MouseEvent('mousedown'),{})) , 0"); pg.mouse.move(130, 60); pg.mouse.down(); pg.mouse.move(190, 80, steps=4); sim(.2); pg.mouse.up(); check("mouse turns the view", J(f"{R}.yaw") < y1 - .05 and J(f"{R}.pitch") < p1 - .01, "%.2f rad" % (J(f"{R}.yaw") - y1))
        # wall: walk at the nearest large static box for a while and make sure we never end up inside it
        put = lambda x, z, yw: J(f"(()=>{{const w={R}.world,y=w.field.at({x},{z});w.physics.walker.setTranslation({{x:{x},y:y+1.05,z:{z}}});{R}.yaw={yw};{R}.pitch=0}})()")
        w = J(f"""(()=>{{const w={R}.world;const c=w.kit.colliders.filter(c=>c.type==='box'&&c.s[0]>6&&c.s[1]>3&&c.s[2]>5&&Math.abs(c.q[1])<.01&&c.p[1]-c.s[1]/2<w.field.at(c.p[0],c.p[2])+1).sort((a,b)=>Math.hypot(a.p[0],a.p[2])-Math.hypot(b.p[0],b.p[2]))[0];return c&&[c.p,c.s]}})()""")
        if w:
            (x, y, z), s = w; put(x + s[0] * .27, z + s[2] / 2 + 2.2, 0); pg.keyboard.down("w"); sim(2.5); pg.keyboard.up("w"); c = pos(); gap = c[2] - (z + s[2] / 2); check("walls stop the player", gap > .15, "%.2f m from the wall" % gap)
        # pick up and throw the first light prop
        i = J(f"{R}.world.physics.props.findIndex(p=>p.mass<30)")
        def prop(): return J(f"(()=>{{const t={R}.world.physics.props[{i}].body.translation();return [t.x,t.y,t.z]}})()")
        q = prop()
        put(q[0], q[2] + 1.5, 0); J(f"{R}.pitch=-.65"); sim(.4); check("prompt appears near an object", "Pick up" in (J(f"{S}.prompt") or ""), J(f"{S}.prompt"))
        i = J(f"{R}.world.physics.props.indexOf({R}.target.p)"); q = prop()
        pg.keyboard.press("e", delay=40); J(f"{R}.pitch=.1"); sim(.8); up = prop(); pg.keyboard.press("f", delay=40); sim(1.5); th = prop(); check("E lifts, F throws", up[1] > q[1] + .3 and d(th, up) > 1.5, "lifted %.2f m, thrown %.1f m" % (up[1] - q[1], d(th, up)))
        # main switch
        sw = J(f"{R}.world.switches[0].pos"); put(sw[0] + 1.6, sw[2], 0); sim(.5); pr = J(f"{S}.prompt") or ""; pg.keyboard.press("e", delay=40); sim(.3); check("power switch works", J(f"{S}.power") is False, pr); pg.keyboard.press("e", delay=40); sim(.2)
        # truck
        t = J(f"(()=>{{const t={R}.world.physics.truck.body.translation();return [t.x,t.y,t.z]}})()"); put(t[0] + 2.4, t[2], 1.57); sim(.5); pg.keyboard.press("e", delay=40); sim(.3); check("E enters the truck", J(f"{R}.driving"))
        ty = J(f"{R}.truckYaw") or 0; pg.keyboard.down("w"); sim(3); v = J(f"{R}.speed"); c = pos(); f = (c[0] - t[0]) * -math.sin(ty) + (c[2] - t[2]) * -math.cos(ty); check("truck drives forward", v > 5 and f > 4, "%.0f km/h, %.1f m" % (v * 3.6, f))
        pg.keyboard.down("a"); y0 = J(f"{R}.truckYaw"); sim(.8); y1 = J(f"{R}.truckYaw"); dy = math.atan2(math.sin(y1 - y0), math.cos(y1 - y0)); check("A steers left", dy > .05, "%.2f rad" % dy)
        n0 = J(f"{R}.skids.count()"); pg.keyboard.down("Space"); sim(1.2); check("handbrake leaves skid marks", J(f"{R}.skids.count()") > n0 + 3, J(f"{R}.skids.count()") - n0)
        for k in ("Space", "a", "w"): pg.keyboard.up(k)
        sim(1.5); pg.keyboard.press("e", delay=40); sim(.5); check("E leaves the truck", not J(f"{R}.driving") and d(pos(), J(f"(()=>{{const t={R}.world.physics.truck.body.translation();return [t.x,t.y,t.z]}})()")) < 5)
        pg.keyboard.press("Escape"); time.sleep(.3); check("Esc pauses", J(f"{S}.phase") == "paused"); 
        pg.set_viewport_size({"width": 1100, "height": 640})
        for w_ in ("Rain", "Fog"): pg.get_by_role("radio", name=w_, exact=True).click(); 
        check("weather buttons work", J(f"{S}.weather") == "fog"); pg.get_by_role("radio", name="Medium").click(); check("graphics preset works", J(f"{S}.settings.quality") == "medium"); pg.get_by_role("radio", name="Low", exact=True).click()
        pg.get_by_label("Time of day").fill("20"); check("time slider works", J(f"{S}.time") == 20); pg.screenshot(path=f"/tmp/shots/ui_{env}.png", timeout=120000)
        pg.get_by_role("button", name="Resume").click(); time.sleep(.3); check("Resume returns to the world", J(f"{S}.phase") == "playing")
        check("no console errors", not errs, errs[:2]); pg.close()
    b.close()
print("failures:", fails); sys.exit(bool(fails))
