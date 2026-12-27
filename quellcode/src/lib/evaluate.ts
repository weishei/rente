import { capitalToday, type Inputs } from "./pension";
import { capitalForStop, coastYear, extraForTarget, levers, simulate, type Lever, type Sim } from "./sim";
import { toInputs, type State } from "./state";
import { level, phases, verdict, type Phase, type Tone } from "./verdict";

/** Alles, was sich beim Ziehen sofort mitbewegt. */
export type Fast = {
  inputs: Inputs;
  sim: Sim;
  /** Sicherheit ohne Erbe. null = kein Erbe eingerechnet. */
  without: number | null;
  title: string;
  text: string;
  tone: Tone;
  word: string;
  phases: Phase[];
};
export function fast(s: State): Fast {
  const inputs = toInputs(s);
  const sim = simulate(inputs, {}, true);
  const without = inputs.gifts.length ? simulate({ ...inputs, gifts: [] }).success : null;
  return { inputs, sim, without, ...verdict(sim, inputs, without), word: level(sim.success).word, phases: phases(sim.plan, inputs) };
}

/** Was mehrere Durchläufe braucht und kurz nach dem Loslassen folgt. */
export type Slow = {
  inputs: Inputs;
  coast: number | null;
  /** Heute vorhandenes und nötiges Kapital, um sofort mit dem Sparen aufzuhören. */
  have: number;
  needed: number;
  /** Sicherheit, wenn ab heute nichts mehr gespart wird. */
  stopped: number;
  levers: Lever[];
  extra: number | null;
};
export function slow(s: State): Slow {
  const inputs = toInputs(s);
  return {
    inputs,
    coast: coastYear(inputs),
    have: capitalToday(inputs),
    needed: capitalForStop(inputs),
    stopped: simulate(inputs, { stopYear: 0 }).success,
    levers: levers(inputs),
    extra: extraForTarget(inputs),
  };
}
