// Umstellungen für "Ab wann muss ich nicht mehr sparen?".
import { futurePoints, type Inputs, type Person } from "./pension";

/**
 * Entgeltpunkte, wenn das Gehalt nach `k` Jahren auf "ab dann" wechselt.
 * Die Sparrate bleibt davon unberührt.
 */
export function withSalarySwitch(inputs: Inputs, k: number): Inputs {
  const change = (p: Person): Person =>
    p.salaryAfter == null
      ? p
      : { ...p, futurePoints: futurePoints(p, inputs.years, inputs.settings, k) };
  return { ...inputs, p1: change(inputs.p1), p2: change(inputs.p2) };
}

/** Startkapital des Haushalts auf `total` setzen; der Anteil der Kursgewinne bleibt gleich. */
export function withCapital(inputs: Inputs, total: number): Inputs {
  const sum = inputs.p1.capital + (inputs.partner ? inputs.p2.capital : 0);
  if (sum <= 0)
    return {
      ...inputs,
      p1: { ...inputs.p1, capital: total, gain: 0 },
      p2: { ...inputs.p2, capital: 0, gain: 0 },
    };
  const f = total / sum;
  const scale = (p: Person): Person => ({ ...p, capital: p.capital * f, gain: p.gain * f });
  return { ...inputs, p1: scale(inputs.p1), p2: scale(inputs.p2) };
}
