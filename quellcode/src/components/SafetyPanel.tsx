import { useMemo } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { SCENARIOS, type Inputs } from "@/lib/pension";
import { simulate } from "@/lib/sim";
import { pct } from "@/lib/verdict";
import { eur, nf } from "@/lib/format";
import { NumberField } from "./NumberField";
import { InfoTip } from "./Info";
import { toneText } from "./ui";

export const LEVELS = [
  { range: "unter 60", word: "Riskant", text: "Eher Glückssache. Hier solltest du etwas ändern.", tone: "bad" },
  { range: "60 bis 84", word: "Knapp", text: "Klappt oft, aber schwache Jahre können es kippen.", tone: "mid" },
  { range: "85 bis 95", word: "Solide", text: "Hält auch viele schlechte Börsenjahre aus.", tone: "good" },
  { range: "über 95", word: "Sehr sicher", text: "Mehr sparen bringt kaum noch Sicherheit.", tone: "good" },
] as const;

export function SafetyExplained() {
  return (
    <>
      <p>
        Die Börse schwankt. Der Rechner spielt deshalb 2.000 mögliche Entwicklungen durch und zählt, wie oft das Geld bis
        zum Schluss reicht. „35 von 100“ heißt: In 35 von 100 Fällen reicht es, in 65 nicht.
      </p>
      <LevelList />
    </>
  );
}

export function LevelList() {
  return (
    <ul className="divide-y divide-border">
      {LEVELS.map((l) => (
        <li key={l.word} className="py-2">
          <span className="flex justify-between font-semibold">
            <span className={toneText[l.tone]}>{l.word}</span>
            <span className="text-muted-foreground">{l.range}</span>
          </span>
          <span className="text-sm">{l.text}</span>
        </li>
      ))}
    </ul>
  );
}

const RISK = [
  { label: "Breit gestreute Aktien (ETF)", sd: 15 },
  { label: "70 % Aktien, 30 % Anleihen", sd: 11 },
  { label: "Halb Aktien, halb Anleihen", sd: 8 },
  { label: "Defensiv, wenig Aktien", sd: 6 },
  { label: "Nur Tages- und Festgeld", sd: 1 },
];

function RiskSelect({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const match = RISK.find((o) => o.sd === value);
  return (
    <div>
      <label className="block text-sm font-medium text-muted-foreground">
        {label}
        <select
          value={match ? String(match.sd) : "custom"}
          onChange={(e) => onChange(e.target.value === "custom" ? 20 : Number(e.target.value))}
          className="mt-1 h-12 w-full rounded-xl border border-border bg-background px-3 text-base font-semibold text-foreground"
        >
          {RISK.map((o) => (
            <option key={o.sd} value={o.sd}>
              {o.label}
            </option>
          ))}
          <option value="custom">Eigener Wert</option>
        </select>
      </label>
      {!match && (
        <div className="mt-3">
          <NumberField label="Schwankung pro Jahr" suffix="%" value={value} onChange={(v) => onChange(Math.min(40, v))} />
        </div>
      )}
    </div>
  );
}

export function SafetyPanel({ inputs, setSdAcc, setSdWd }: { inputs: Inputs; setSdAcc: (v: number) => void; setSdWd: (v: number) => void }) {
  const sc = SCENARIOS[1]!;
  const { success, fan } = useMemo(() => simulate(inputs, sc, { fan: true }), [inputs, sc]);
  const end = fan[fan.length - 1]!;
  const data = fan.map((f) => ({ age: f.age, band: [Math.round(f.p10), Math.round(f.p90)], p50: Math.round(f.p50) }));
  return (
    <>
      <p className="text-base">
        In <strong>{pct(success)} von 100</strong> Fällen reicht das Geld bis {end.age}. Das Ergebnis rechnet sich bei
        jeder Änderung von selbst neu.
      </p>
      <LevelList />
      <div className="mt-2 h-64 w-full" role="img" aria-label={`Bandbreite des Vermögens nach Alter. Mittlerer Verlauf zum Ruhestand: ${eur(fan[inputs.years]!.p50)}.`}>
        <ResponsiveContainer>
          <ComposedChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
            <XAxis dataKey="age" tick={{ fontSize: 13 }} minTickGap={24} stroke="var(--color-muted-foreground)" />
            <YAxis width={52} tick={{ fontSize: 13 }} stroke="var(--color-muted-foreground)" tickFormatter={(v) => `${nf(v / 1000)}k`} />
            <ReferenceLine x={inputs.p1.age + inputs.years} stroke="var(--color-foreground)" strokeDasharray="6 4" />
            <Area dataKey="band" stroke="none" fill="var(--color-chart-1)" fillOpacity={0.2} isAnimationActive={false} />
            <Line dataKey="p50" stroke="var(--color-chart-1)" strokeWidth={3} dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Linie: mittlerer Verlauf. Fläche: 80 von 100 Fällen liegen darin. Gestrichelt: Ruhestandsbeginn. Heutige
        Kaufkraft.
      </p>
      <div className="mt-4 grid gap-3">
        <p className="flex items-center text-base font-bold">
          Wie ist das Geld angelegt?
          <InfoTip
            title="Wie ist das Geld angelegt?"
            text="Bestimmt nur, wie stark die Rendite schwankt, nicht wie hoch sie im Schnitt ist. Wer wenig Aktien hat, sollte deshalb auch auf das Szenario „Vorsichtig“ schauen. Fehlt viel Geld, kann mehr Schwankung die Zahl sogar anheben, weil dann nur noch Glückstreffer helfen. Das ist kein Vorteil."
          />
        </p>
        <RiskSelect label="Bis zum Ruhestand" value={inputs.mcSdAcc} onChange={setSdAcc} />
        <RiskSelect label="Im Ruhestand" value={inputs.mcSdWd} onChange={setSdWd} />
      </div>
    </>
  );
}
