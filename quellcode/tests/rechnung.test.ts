// Unabhängige Gegenrechnung: eigener Code, Monat für Monat, durchgehend in Euro des jeweiligen Jahres.
// Der Rechenkern arbeitet dagegen in Jahresschritten und heutiger Kaufkraft. Beide müssen zusammenpassen.
import * as P from "../src/lib/pension";
import * as S from "../src/lib/sim";
import { market } from "../src/lib/market";
import { official } from "../src/lib/official";

let seed = 4711;
const R = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const ri = (a: number, b: number) => Math.floor(a + R() * (b - a + 1));
let bad = 0;
const n: Record<string, number> = {};
const check = (what: string, ok: boolean, ...info: unknown[]) => {
  n[what] = (n[what] ?? 0) + 1;
  if (!ok) { bad++; if (bad < 40) console.log("FEHLER", what, ...info); }
};

const TAB = "13.5 12 12 12 12 12 11.5 11.5 11.2 11 10.7 10.4 10.2 10 9.7 9.5 9.3 9.1 8.8 8.6 8.4 8.2 8.1 7.9 7.7 7.5 7.3 7.2 7 6.8 6.7 6.5 6.4 6.3 6.1 6 5.9 5.7 5.6 5.5 5.4 5.3 5.3 5.2 5.1 5 4.9 4.8".split(" ").map(Number);

function person(): P.Person {
  const age = R() < 0.1 ? ri(63, 74) : ri(22, 62), from = ri(20, 64);
  return {
    age, salary: R() < 0.1 ? 0 : ri(15, 180) * 1000, kind: R() < 0.55 ? "drv" : R() < 0.8 ? "fund" : "none",
    points: R() < 0.3 ? 0 : ri(0, 40), insured: R() < 0.4 ? ri(0, 45) : null, children: R() < 0.6 ? 0 : ri(1, 3),
    fund: { earned: ri(0, 1500), perYear: R() < 0.6 ? null : ri(0, 180), start: ri(62, 68), deduction: ri(10, 40) },
    capital: ri(0, 9) * ri(0, 90000), rate: ri(0, 25) * 100, growth: ri(0, 4),
    pause: R() < 0.3 ? { from, to: from + ri(1, 12), salary: R() < 0.3 ? 0 : ri(5, 60) * 1000, rate: ri(0, 8) * 100 } : null,
  };
}
function household(): P.Inputs {
  const persons = R() < 0.5 ? [person()] : [person(), person()];
  const years = ri(0, Math.max(0, 72 - persons[0]!.age)), duration = ri(5, 42);
  return {
    persons, years, duration, wish: ri(10, 90) * 100,
    change: R() < 0.4 ? { year: ri(0, years + duration), factor: ri(50, 120) / 100 } : null,
    other: ri(0, 4) * 150, health: R() < 0.2 ? null : { amount: R() < 0.6 ? null : ri(0, 12) * 100 },
    gifts: R() < 0.5 ? [] : Array.from({ length: ri(1, 2) }, () => ({ amount: ri(1, 40) * 10000, year: ri(0, years + duration - 1) })),
    ter: ri(0, 10) / 10, deduction: ri(0, 30), church: R() < 0.4,
    market: market(ri(-10, 10) * 10, ri(0, 10) * 10, ri(0, 10) * 10), official: official(new Date(R() < 0.5 ? "2026-12-27" : "2027-02-01")),
  };
}

/** Eine Rente je Eintrag: Beginn in Jahren ab heute, netto zu Beginn, jährliche Kaufkraft. */
function renten(i: P.Inputs) {
  const o = i.official, out: { who: number; main: boolean; y: number; netto: number; t: number }[] = [];
  i.persons.forEach((p, who) => {
    const pausiert = (a: number) => !!p.pause && a >= p.pause.from && a < p.pause.to;
    if (p.kind === "fund") {
      const y0 = Math.max(p.fund.start - p.age, i.years), t = (100 + i.market.fundGrowth) / (100 + i.market.inflation);
      let g = p.fund.earned * t ** y0;
      for (let y = 0; y < i.years; y++) {
        const a = p.age + y, sal = Math.min(o.bbg, pausiert(a) ? p.pause!.salary : p.salary), voll = Math.min(o.bbg, p.salary);
        const plus = p.fund.perYear === null ? (sal * 0.186 * TAB[Math.max(0, Math.min(47, a - 20))]!) / 1200 : pausiert(a) ? (voll ? (p.fund.perYear * sal) / voll : 0) : p.fund.perYear;
        g += plus * t ** (y0 - y - 0.5);
      }
      out.push({ who, main: true, y: y0, netto: g * (1 - p.fund.deduction / 100), t });
    }
    let ep = p.points, vj = p.insured ?? Math.max(0, p.age - 17);
    const max = o.bbg / o.durchschnittsentgelt;
    for (let y = 0; y < i.years; y++) {
      const a = p.age + y, sal = pausiert(a) ? p.pause!.salary : p.salary;
      if (p.kind === "drv") ep += Math.min(max, sal / o.durchschnittsentgelt);
      if (!(pausiert(a) && p.pause!.salary === 0 && p.children === 0)) vj++;
    }
    const lang = p.pause ? p.pause.to - p.pause.from : 0;
    for (let k = 0; k < 3 * p.children; k++) {
      const eigen = p.kind === "drv" ? Math.min(max, (k < lang ? p.pause!.salary : p.salary) / o.durchschnittsentgelt) : 0;
      ep += Math.max(0, Math.min(1, max - eigen));
    }
    // Fünf Beitragsjahre: ohne alte Punkte reichen dafür erst zwei Kinder.
    if (p.kind !== "drv" && p.points === 0 && p.children < 2) return;
    const start = Math.max(p.kind === "drv" && vj >= 35 ? 63 : 67, p.age + i.years), mon = 12 * (start - 67);
    const zf = mon < 0 ? 1 - Math.min(48, -mon) * 0.003 : 1 + 12 * (start - Math.max(67, p.age)) * 0.005;
    out.push({ who, main: p.kind === "drv", y: start - p.age, netto: ep * zf * o.rentenwert * (1 - i.market.cut / 100) * (1 - i.deduction / 100), t: 1 });
  });
  return out;
}

/** Monatsgenauer Verlauf. g(y) = Rendite des Jahres als Faktor vor Kosten. Liefert Kapital und ob es reicht. */
function verlauf(i: P.Inputs, g: (y: number) => number, bedarf?: number[]) {
  const infl = 1 + i.market.inflation / 100, c = i.persons.length, satz = i.church ? 0.2782 : 0.26375, list = renten(i);
  const topf = i.persons.reduce((a, p) => a + p.capital, 0);
  let wert = topf, bezahlt = topf;
  for (let y = 0; y < i.years; y++) {
    const m = (g(y) - i.ter / 100) ** (1 / 12);
    for (const h of i.gifts) if (h.year === y) { wert += h.amount * infl ** y; bezahlt += h.amount * infl ** y; }
    let rate = 0;
    for (const p of i.persons) { const a = p.age + y; rate += p.pause && a >= p.pause.from && a < p.pause.to ? p.pause.rate : p.rate * (1 + p.growth / 100) ** y; }
    for (let k = 0; k < 12; k++) { wert = wert * m + rate; bezahlt += rate; }
    bezahlt += Math.max(0, Math.min((1000 * c) / i.market.before.taxable, wert - bezahlt));
  }
  const st = i.market.shift * Math.max(0, wert - bezahlt) * i.market.before.taxable * satz;
  bezahlt = (1 - i.market.shift) * bezahlt + i.market.shift * wert - st;
  wert -= st;
  const kapital = wert / infl ** i.years;
  const need: number[] = [], kv: number[] = [];
  let leer: number | null = null;
  for (let k = 0; k < i.duration; k++) {
    const y = i.years + k, preis = infl ** y;
    const wunsch = i.wish * (i.change && y >= i.change.year ? i.change.factor : 1);
    const ein = list.reduce((a, r) => a + (y >= r.y ? r.netto * r.t ** (y - r.y) : 0), 0) + i.other;
    for (const h of i.gifts) if (h.year === y) { wert = Math.max(0, wert) + h.amount * preis; bezahlt = Math.max(0, bezahlt) + h.amount * preis; }
    const m = (g(y) - i.ter / 100) ** (1 / 12);
    let bed: number;
    if (bedarf) bed = bedarf[k]!;
    else {
      const offen = i.persons.filter((_, w) => { const r = list.find((x) => x.who === w && x.main); return !r || y < r.y; }).length;
      let beitrag = 0;
      if (i.health && offen) {
        if (i.health.amount !== null) beitrag = offen * i.health.amount;
        else {
          // Gewinnanteil zur Jahresmitte
          const q = wert > 0 ? Math.max(0, 1 - bezahlt / (wert * m ** 6)) : 0;
          const pct = 16.9 + (i.persons.some((p) => p.children > 0) ? 3.6 : i.official.year === 2026 ? 4.2 : 4.5);
          for (let r = 0; r < 40; r++) {
            const basis = (Math.max(0, wunsch + beitrag - ein) * q * i.market.after.taxable + i.other) / c;
            beitrag = (offen * Math.min(i.official.kvMax, Math.max(i.official.kvMin, basis)) * pct) / 100;
          }
        }
      }
      bed = Math.max(0, wunsch + beitrag - ein);
      kv.push(beitrag);
    }
    need.push(bed);
    // Monatlich verkaufen, Preise steigen zum Jahreswechsel. Steuer auf den Gewinnanteil, sobald der Freibetrag aufgebraucht ist.
    let frei = 1000 * c;
    for (let mo = 0; mo < 12; mo++) {
      wert *= m;
      // Kaufkraft gleichmäßig übers Jahr, wie im Rechenkern
      const aus = bed * preis * infl ** ((mo + 1) / 12);
      if (aus <= 0) continue;
      const q = wert > 0 ? Math.max(0, 1 - bezahlt / wert) : 0;
      const pfl = aus * q * i.market.after.taxable, nutz = Math.min(frei, pfl);
      frei -= nutz;
      const s = (pfl - nutz) * satz, weg = aus + s;
      bezahlt *= wert > weg ? 1 - weg / wert : 0;
      wert -= weg;
      if (wert < 0) { if (leer === null) leer = i.persons[0]!.age + y + mo / 12; wert = 0; bezahlt = 0; }
    }
    // Freibetrag im Rechenkern: Wert zu Jahresbeginn. Hier ebenso, daher kein Rest ins nächste Jahr.
  }
  return { kapital, need, kv, leer, ende: wert };
}

const nah = (a: number, b: number, rel: number, abs: number) => Math.abs(a - b) <= Math.max(abs, rel * Math.max(Math.abs(a), Math.abs(b)));

// 1) Mittlerer Verlauf
for (let t = 0; t < 1500; t++) {
  const i = household(), p = P.plan(i), b = i.market.before, a = i.market.after;
  const v = verlauf(i, (y) => 1 + (y < i.years ? b.ret : a.ret) / 100);
  check("Kapital zum Ruhestand", nah(p.capital, v.kapital, 1e-9, 1e-3), p.capital, v.kapital);
  const mine = p.pensions.reduce((s, x) => s + x.net, 0), ref = renten(i).reduce((s, x) => s + x.netto, 0);
  check("Renten", nah(mine, ref, 1e-9, 1e-6), mine, ref);
  // Krankenversicherung und Bedarf, solange noch Geld da ist
  const bis = Math.min(i.duration, v.leer === null ? 99 : Math.floor(v.leer - i.persons[0]!.age - i.years) - 1);
  for (let k = 0; k < bis; k++) check("Bedarf je Jahr", nah(p.years[k]!.need, v.need[k]!, 0.004, 3), k, p.years[k]!.need, v.need[k]!, p.years[k]!.health, v.kv[k]);
  if ((p.emptyAge === null) !== (v.leer === null)) check("reicht es?", Math.min(p.path[p.path.length - 1]!, v.ende / (1 + i.market.inflation / 100) ** (i.years + i.duration)) < 0.02 * Math.max(20000, p.capital) || (p.emptyAge ?? v.leer)! > i.persons[0]!.age + i.years + i.duration - 0.5, p.emptyAge, v.leer);
  else if (p.emptyAge !== null) check("leer mit", Math.abs(p.emptyAge - v.leer!) <= 0.26, p.emptyAge, v.leer);
}

// 2) Zufallsverläufe: jeder Lauf einzeln nachgerechnet, mit denselben Zufallszahlen
function zufall(i: P.Inputs) {
  // Zufallszahlen unabhängig nachgebildet
  let a = 20261284;
  const rng = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const z: number[][] = [];
  for (let r = 0; r < 1000; r++) { const w: number[] = []; for (let y = 0; y < 128; y++) w.push(Math.sqrt(-2 * Math.log(Math.max(1e-12, rng()))) * Math.cos(2 * Math.PI * rng())); z.push(w, w.map((x) => -x)); }
  return z;
}
const Z = zufall(household());
const sig = (ret: number, sd: number) => { const m = 1 + ret / 100, s = sd / 100; return Math.sqrt(Math.log((1 + Math.sqrt(1 + (4 * s * s) / (m * m))) / 2)); };
let groesste = 0;
for (let t = 0; t < 40; t++) {
  const i = household(), s = S.simulate(i), b = i.market.before, a = i.market.after, s1 = sig(b.ret, b.sd), s2 = sig(a.ret, a.sd);
  const need = s.plan.years.map((y) => y.need);
  let ok = 0;
  for (let r = 0; r < 2000; r++) if (verlauf(i, (y) => (y < i.years ? (1 + b.ret / 100) * Math.exp(s1 * Z[r]![y]!) : (1 + a.ret / 100) * Math.exp(s2 * Z[r]![y]!)), need).leer === null) ok++;
  const d = Math.abs(s.success - ok / 20);
  groesste = Math.max(groesste, d);
  check("Sicherheit", d <= 0.6, s.success, ok / 20, i.years, i.duration);
}

// 3) Logik: Mehr Geld, weniger Bedarf und Erbe dürfen nie schaden. Ziele werden genau getroffen.
for (let t = 0; t < 250; t++) {
  const i = household(), base = S.simulate(i).success;
  const persons = (f: (p: P.Person) => P.Person) => ({ ...i, persons: i.persons.map(f) });
  check("mehr Kapital", S.simulate(persons((p) => ({ ...p, capital: p.capital + 20000 }))).success >= base - 0.2, base);
  check("weniger Bedarf", S.simulate({ ...i, wish: i.wish * 0.95 }).success >= base - 1e-9);
  check("Erbe", S.simulate({ ...i, gifts: [...i.gifts, { amount: 50000, year: ri(0, i.years + i.duration - 1) }] }).success >= base - 0.2, base);
  check("Krankenversicherung kostet", S.simulate({ ...i, health: null }).success >= base - 1e-9);
  const e = S.extraForTarget(i), T = P.totalRate(i.persons);
  const mit = (x: number) => S.simulate({ ...i, persons: i.persons.map((p, k) => ({ ...p, rate: P.splitRate(i.persons, T + x)[k]! })) }).success;
  if (e) check("Zusatzrate trifft das Ziel", Math.round(mit(e)) >= 85 && Math.round(mit(e - 10)) < 85, e, mit(e), mit(e - 10));
  const c = S.coastYear(i);
  let k: number | null = null;
  for (let y = 0; y <= i.years && k === null; y++) if (Math.round(S.simulate(i, { stopYear: y }).success) >= 85) k = y;
  check("Ab wann nicht mehr sparen", c === k, c, k);
  const nötig = S.capitalForStop(i), da = P.capitalToday(i);
  if (Math.abs(da - nötig) > 1500) check("nötiges Kapital heute", (da >= nötig) === (Math.round(S.simulate(i, { stopYear: 0 }).success) >= 85), da, nötig);
  const f = S.simulate(i, {}, true).fan;
  check("Kurve passt zur Zahl", (f[f.length - 1]!.low > 0) === (base > 85) || Math.abs(base - 85) < 0.2, base, f[f.length - 1]!.low);
}
// 4) Bekannte Einzelfälle, von Hand nachgerechnet
{
  const o = official(new Date("2026-12-27"));
  const p = (x: Partial<P.Person>): P.Person => ({ age: 40, salary: 51944, kind: "drv", points: 20, insured: null, children: 0, fund: { earned: 0, perYear: null, start: 67, deduction: 0 }, capital: 0, rate: 0, growth: 0, pause: null, ...x });
  const i = (persons: P.Person[], years: number, x: Partial<P.Inputs> = {}): P.Inputs => ({ persons, years, duration: 20, wish: 2000, change: null, other: 0, health: null, gifts: [], ter: 0, deduction: 0, church: false, market: { ...market(0, 100, 100), cut: 0 }, official: o, ...x });
  const net = (q: P.Inputs, k = 0) => P.pensions(q)[k]?.net ?? 0;
  check("Durchschnittsgehalt bringt 1 Punkt je Jahr", nah(net(i([p({})], 27)), 47 * 42.52, 0, 0.01));
  check("mit 63: 14,4 % Abschlag", nah(net(i([p({})], 23)), 43 * 42.52 * 0.856, 0, 0.01));
  check("mit 70: 18 % Zuschlag", nah(net(i([p({})], 30)), 50 * 42.52 * 1.18, 0, 0.01));
  check("schon 72: kein Zuschlag", nah(net(i([p({ age: 72, points: 40 })], 0)), 40 * 42.52, 0, 0.01));
  check("nur 30 Versicherungsjahre: erst ab 67", P.pensions(i([p({ insured: 7 })], 23))[0]!.startAge === 67);
  check("ein Kind ohne alte Punkte: kein Anspruch", P.pensions(i([p({ kind: "fund", points: 0, children: 1 })], 27)).length === 1);
  check("zwei Kinder: 6 Punkte", nah(net(i([p({ kind: "none", points: 0, children: 2 })], 27)), 6 * 42.52, 0, 0.01));
  check("Versorgungswerk: 10.000 € Beitrag mit 31 sind 1.040 € im Jahr", nah(P.fundEstimate(10000 / 0.186, 31, o) * 12, 1040, 0, 0.01));
  check("Krankenversicherung mindestens 278,17 €", nah(P.healthFee(0, i([p({})], 0)), 278.17, 0, 0.01));
  check("Krankenversicherung 2027 mit Kind höchstens 1.306,88 €", nah(P.healthFee(99999, i([p({ children: 1 })], 0, { official: official(new Date("2027-03-01")) })), 1306.88, 0, 0.01));
  check("100.000 € bei 6 % über 10 Jahre", nah(P.plan(i([p({ capital: 100000 })], 10)).capital, (100000 * 1.06 ** 10) / 1.02 ** 10, 1e-9, 0.01));
}
console.log(n, "größte Abweichung der Sicherheit", groesste.toFixed(2), "Punkte");
console.log("Fehler", bad);
process.exit(bad ? 1 : 0);
