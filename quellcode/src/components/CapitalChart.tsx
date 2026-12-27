import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Inputs, Result } from "@/lib/pension";
import { eur, nf } from "@/lib/format";

export function CapitalChart({ inputs, results }: { inputs: Inputs; results: Result[] }) {
  const years = Math.round(inputs.years);
  const dur = Math.round(inputs.duration);
  const data: Record<string, number>[] = [];

  for (let y = 0; y <= years + dur; y++) {
    const row: Record<string, number> = { age: inputs.p1.age + y };
    results.forEach((r) => {
      let v: number;
      if (y <= years) {
        const idx = y * 12 - 1;
        v = y === 0 ? inputs.p1.capital + (inputs.partner ? inputs.p2.capital : 0) : (r.acc.path[Math.min(idx, r.acc.path.length - 1)]?.value ?? 0);
      } else {
        const idx = (y - years) * 12 - 1;
        v = r.wd.path[Math.min(idx, r.wd.path.length - 1)]?.value ?? 0;
      }
      row[r.scenario.key] = Math.round(v);
    });
    data.push(row);
  }

  const colors: Record<string, string> = {
    vorsichtig: "var(--color-chart-3)",
    realistisch: "var(--color-chart-1)",
    zuversichtlich: "var(--color-chart-2)",
  };

  return (
    <div>
      <p className="mb-3 text-sm text-muted-foreground">
        Bei gleichmäßiger Rendite, heutige Kaufkraft, Alter von Person 1. Gestrichelt: Ruhestandsbeginn.
      </p>
      <div className="h-72 w-full">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ left: 4, right: 8, top: 8, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
            <XAxis
              dataKey="age"
              tick={{ fontSize: 13 }}
              stroke="var(--color-muted-foreground)"
              minTickGap={24}
            />
            <YAxis
              tick={{ fontSize: 13 }}
              width={54}
              stroke="var(--color-muted-foreground)"
              tickFormatter={(v) => `${nf(v / 1000)}k`}
            />
            <Tooltip
              contentStyle={{
                background: "var(--color-popover)",
                border: "1px solid var(--color-border)",
                borderRadius: 12,
                fontSize: 14,
                color: "var(--color-popover-foreground)",
              }}
              formatter={(v: number, name) => [eur(v), String(name)]}
              labelFormatter={(l) => `Alter ${l}`}
            />
            <ReferenceLine
              x={inputs.p1.age + years}
              stroke="var(--color-foreground)"
              strokeDasharray="6 4"
            />
            {results.map((r) => (
              <Line
                key={r.scenario.key}
                type="monotone"
                dataKey={r.scenario.key}
                name={r.scenario.name}
                stroke={colors[r.scenario.key]}
                strokeWidth={r.scenario.key === "realistisch" ? 3 : 2}
                dot={false}
                isAnimationActive={false}
              />
            ))}
            {results
              .filter((r) => r.depletedAge !== null)
              .map((r) => (
                <ReferenceDot
                  key={`d-${r.scenario.key}`}
                  x={Math.floor(r.depletedAge as number)}
                  y={0}
                  r={5}
                  fill="var(--color-destructive)"
                  stroke="none"
                />
              ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-sm text-muted-foreground">
        {results.map((r) => (
          <span key={r.scenario.key} className="flex items-center gap-1.5">
            <span
              className="h-2 w-4 rounded-full"
              style={{ background: colors[r.scenario.key] }}
            />
            {r.scenario.name}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-destructive" /> Kapital aufgebraucht
        </span>
      </div>
    </div>
  );
}
