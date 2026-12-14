// Phone-width checks: no screen or window is wider than the phone, in both themes, at normal and large text;
// «Коротко» keeps the main blocks and hides the rest. Run: npm run test:layout  (set CHROME_PATH to use another Chromium)
import { chromium } from "playwright";
import http from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import path from "node:path";
import { strict as assert } from "node:assert";

const ROOT = process.cwd(), PORT = 9100 + Math.floor(Math.random() * 500);
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webmanifest": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".wav": "audio/wav" };
const srv = http.createServer((q, r) => {
  let p = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]));
  if (!existsSync(p) || statSync(p).isDirectory()) p = path.join(ROOT, "index.html");
  r.writeHead(200, { "content-type": mime[path.extname(p)] || "application/octet-stream" }); r.end(readFileSync(p));
}).listen(PORT);
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const tok = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: "11111111-1111-4111-8111-111111111111", exp: Math.floor(Date.now() / 1000) + 86400 * 30, role: "authenticated" }) + ".sig";
const sess = JSON.stringify({ access_token: tok, refresh_token: "r1", token_type: "bearer", user: { id: "11111111-1111-4111-8111-111111111111", email: "me@test.tj" } });

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const problems = [];
const SCREENS = ["viewToday", "viewGoal", "viewMoney", "viewNotes", "viewSettings", "viewDisplay", "viewNotifications", "viewProfile"];

for (const fontSize of process.env.LAYOUT_QUICK ? [null] : [null, "20px"]) for (const theme of process.env.LAYOUT_QUICK ? ["dark"] : ["dark", "light"]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  await ctx.addInitScript(a => { localStorage.setItem("LIFE_CONTROL_SUPABASE_AUTH_V1", a); localStorage.setItem("LIFE_CONTROL_V52", JSON.stringify({ version: 58, settings: { onboarded: true } })); }, sess);
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${PORT}/index.html`); await page.waitForTimeout(2200);
  if (fontSize) await page.evaluate(f => { document.documentElement.style.fontSize = f; }, fontSize);
  await page.evaluate(t => document.documentElement.setAttribute("data-theme", t), theme);
  const tag = `${theme}/${fontSize || "17.6px"}`;

  for (const v of SCREENS) {
    const r = await page.evaluate(async v => { showView(v); await new Promise(r => setTimeout(r, 250)); return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }; }, v);
    if (r.sw > r.cw + 1) problems.push(`${tag}: screen ${v} is ${r.sw}px wide on a ${r.cw}px phone`);
  }
  await page.evaluate(() => showView("viewToday"));
  const names = await page.evaluate(() => [...new Set([...document.documentElement.innerHTML.matchAll(/function (open[A-Za-z0-9_]*)\(/g)].map(m => m[1]))]);
  let opened = 0;
  for (const n of names) {
    const r = await page.evaluate(async n => {
      try { if (typeof window[n] !== "function") return null; window[n](); } catch (e) { return null; }
      await new Promise(r => setTimeout(r, 300));
      const back = document.querySelector("#modalBack"), m = document.querySelector("#modal");
      const open = back && !back.hidden && m && m.offsetParent !== null;
      const out = open ? { scroll: m.scrollWidth, client: m.clientWidth } : null;
      try { closeModal(); } catch (e) { }
      await new Promise(r => setTimeout(r, 100)); return out;
    }, n);
    if (r) { opened++; if (r.scroll > r.client + 1) problems.push(`${tag}: window ${n} is ${r.scroll}px wide in a ${r.client}px frame`); }
  }
  { // the window that overflowed on a phone: its AI button shows a long text while Google is busy
    const r = await page.evaluate(async () => {
      openLifeAnalysis(); await new Promise(r => setTimeout(r, 300));
      const b = document.querySelector("#deepAiBtn span"); if (b) b.textContent = "⏳ Google перегружен, пробую другую модель…";
      await new Promise(r => setTimeout(r, 150));
      const m = document.querySelector("#modal"); const out = { scroll: m.scrollWidth, client: m.clientWidth, hasBtn: !!b };
      closeModal(); return out;
    });
    if (!r.hasBtn) problems.push(`${tag}: the AI button of «Полный разбор» was not found`);
    else if (r.scroll > r.client + 1) problems.push(`${tag}: «Полный разбор» with the long AI text is ${r.scroll}px wide in a ${r.client}px frame`);
  }
  if (opened < 8) problems.push(`${tag}: only ${opened} windows could be opened — the check lost its power`);
  if (errors.length) problems.push(`${tag}: page errors: ${errors.slice(0, 2).join(" | ")}`);
  console.log(`${tag}: ${SCREENS.length} screens, ${opened} windows checked`);

  if (!fontSize && theme === "dark") {
    // «Коротко»
    const r = await page.evaluate(async () => {
      showView("viewToday");
      const vis = sel => { const n = document.querySelector(sel); return !!n && getComputedStyle(n).display !== "none"; };
      const before = { rhythm: vis("#viewToday>.jl-rhythm"), week: vis("#viewToday>.jl-week") };
      showView("viewSettings"); const sw = document.getElementById("setBrief"); if (!sw) return { missing: true }; sw.checked = true; sw.dispatchEvent(new Event("change")); showView("viewToday");
      await new Promise(r => setTimeout(r, 200));
      const on = { hero: vis("#todayHero"), goal: vis("#tgCard"), rhythm: vis("#viewToday>.jl-rhythm"), week: vis("#viewToday>.jl-week"), habits: vis("#viewToday>.jl-habits"), report: vis("#viewToday>.jl-report"), saved: state.settings.briefToday === true };
      showView("viewSettings"); sw.checked = false; sw.dispatchEvent(new Event("change")); showView("viewToday");
      await new Promise(r => setTimeout(r, 200));
      const off = { rhythm: vis("#viewToday>.jl-rhythm"), week: vis("#viewToday>.jl-week"), saved: state.settings.briefToday === false };
      return { before, on, off };
    });
    try {
      assert.ok(!r.missing, "the «Коротко» switch is missing in settings");
      assert.ok(r.before.rhythm && r.before.week, "by default every block is shown");
      assert.ok(r.on.hero && r.on.goal && r.on.saved, "«Коротко» keeps the clock card and the goal");
      assert.ok(!r.on.rhythm && !r.on.week && !r.on.habits && !r.on.report, "«Коротко» hides the long blocks");
      assert.ok(r.off.rhythm && r.off.week && r.off.saved, "switching «Коротко» off brings everything back");
      console.log("brief mode: ok");
    } catch (e) { problems.push("brief mode: " + e.message + " " + JSON.stringify(r)); }
  }
  await ctx.close();
}
await browser.close(); srv.close();
if (problems.length) { console.error("\nLAYOUT PROBLEMS:\n- " + problems.join("\n- ")); process.exit(1); }
console.log("\nlayout: all screens and windows fit the phone; brief mode works");
