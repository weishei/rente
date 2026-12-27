import { chromium } from "playwright";
export const URL0 = "http://localhost:8124/index.html";
/** Öffnet die App in iPhone-Größe. h = sichtbare Höhe der App (ohne Statusleiste). */
export async function open({ light = false, w = 402, h = 812, store = null, date = null, touch = true, scale = 2 } = {}) {
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, isMobile: touch, hasTouch: touch, reducedMotion: "reduce" });
  const p = await c.newPage(); const errs = [];
  p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  p.on("pageerror", (e) => errs.push(String(e)));
  p.on("request", (r) => { if (/^http/.test(r.url()) && !r.url().startsWith(new URL(URL0).origin)) errs.push("Netz: " + r.url()); });
  if (date) await p.clock.setFixedTime(new Date(date));
  const all = { ...(light ? { "altersvorsorge-rechner-v3-ansicht": "hell" } : {}), ...(store ?? {}) };
  await p.addInitScript((s) => { for (const k in s) if (localStorage.getItem(k) === null) localStorage.setItem(k, s[k]); }, all);
  await p.goto(URL0); await p.waitForSelector("h1, h2, [role=switch], header"); await p.waitForTimeout(350);
  return { b, p, errs };
}
export const V3 = "altersvorsorge-rechner-v3", V2 = "altersvorsorge-rechner-v2";
