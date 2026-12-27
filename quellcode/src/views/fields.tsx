// Alle Eingaben als Bausteine. Der geführte Start und die Seite "Angaben" nutzen dieselben.
import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Choice, Figure, NameField, Slider, Toggle } from "@/components/fields";
import { childPoints, fundEstimate, hasClaim, insuredGuess, selfInsured } from "@/lib/pension";
import { sigma } from "@/lib/sim";
import { market, moodWord } from "@/lib/market";
import { linear, SCALES } from "@/lib/scale";
import { guessEarned, guessPoints, officialOf, partnerName, toInputs, type PersonState, type State } from "@/lib/state";
import type { Fast } from "@/lib/evaluate";
import { eur, nf } from "@/lib/format";

export type Who = "p1" | "p2";
/** Ändern. Die Namen dahinter gelten danach als vom Menschen bestätigt. */
export type Edit = {
  state: (patch: Partial<State>, ...known: string[]) => void;
  person: (k: Who, patch: Partial<PersonState>, ...known: string[]) => void;
};
type P = { s: State; k: Who; edit: Edit };

export function Fold({ title, children, open: start = false }: { title: string; children: ReactNode; open?: boolean }) {
  const [open, setOpen] = useState(start);
  return (
    <div className="border-t border-line">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-14 w-full items-center justify-between text-left text-[16px] font-semibold">
        {title}
        <ChevronDown className={`h-5 w-5 text-soft transition-transform ${open ? "rotate-180" : ""}`} strokeWidth={1.75} />
      </button>
      {open && <div className="pb-3">{children}</div>}
    </div>
  );
}

export function Age({ s, k, edit }: P) {
  return <Slider id={`${k}.age`} label="Alter" unit="Jahre" value={s[k].age} scale={linear(18, 80)} limit={90} guess={!s.known.includes(`${k}.age`)} onChange={(age) => edit.person(k, { age }, `${k}.age`)} />;
}

export function Salary({ s, k, edit }: P) {
  return (
    <Slider
      id={`${k}.salary`}
      label="Gehalt im Jahr"
      unit="€"
      value={s[k].salary}
      scale={SCALES.salary}
      guess={!s.known.includes(`${k}.salary`)}
      onChange={(salary) => edit.person(k, { salary }, `${k}.salary`)}
      info="Brutto, mit Bonus und Urlaubsgeld. Daraus ergibt sich, wie viel Rente mit jedem weiteren Arbeitsjahr dazukommt. Die App nimmt an, dass das Gehalt mit den Löhnen in Deutschland mitwächst."
    />
  );
}

export function KindOf({ s, k, edit }: P) {
  return (
    <Choice
      label="Rente"
      value={s[k].kind}
      onChange={(kind) => edit.person(k, { kind })}
      options={[
        ["drv", "Gesetzlich"],
        ["fund", "Versorgungswerk"],
        ["none", "Keine"],
      ]}
      info="Versorgungswerk: für Berufe mit eigener Kammer, zum Beispiel Anwältin, Arzt oder Architekt. Keine: zum Beispiel Selbstständige ohne Rentenversicherung. Für Beamte passt die App noch nicht."
    />
  );
}

/** Der bisherige Rentenanspruch: Entgeltpunkte oder Rente laut Mitteilung. */
export function Claim({ s, k, edit }: P) {
  const p = s[k];
  const o = officialOf(s);
  if (p.kind === "none") return null;
  if (p.kind === "drv")
    return (
      <Slider
        id={`${k}.points`}
        label="Entgeltpunkte"
        unit="Punkte"
        dec={2}
        value={p.points ?? guessPoints(p, o)}
        scale={SCALES.points}
        limit={90}
        guess={p.points === null}
        onGuess={p.points === null ? undefined : () => edit.person(k, { points: null })}
        onChange={(points) => edit.person(k, { points })}
        hint={p.points === null ? "Steht im Brief „Renteninformation“ der Deutschen Rentenversicherung." : undefined}
        info="Die Punkte, die du bisher für die gesetzliche Rente gesammelt hast. Ein Punkt entspricht einem Jahr mit Durchschnittsverdienst."
      />
    );
  return (
    <Slider
      id={`${k}.earned`}
      label="Rente laut Mitteilung"
      unit="€"
      dec={2}
      value={p.earned ?? guessEarned(p, o)}
      scale={SCALES.earned}
      guess={p.earned === null}
      onGuess={p.earned === null ? undefined : () => edit.person(k, { earned: null })}
      onChange={(earned) => edit.person(k, { earned })}
      hint={`Ein weiteres Arbeitsjahr bringt etwa ${eur(p.perYear ?? fundEstimate(p.salary, p.age, o))} im Monat dazu.`}
      info="Das Versorgungswerk schickt jedes Jahr eine Mitteilung. Gemeint ist die bisher erreichte Monatsrente (brutto), oft Anwartschaft genannt. Nicht die Hochrechnung bis 67, sonst wird zu viel gerechnet. Steht dort ein Jahresbetrag, teile ihn durch 12. Was jedes weitere Arbeitsjahr bringt, schätzt die App aus dem Gehalt, nach den Regeln des Versorgungswerks der Anwälte und Steuerberater in Bayern."
    />
  );
}

export function Savings({ s, k, edit }: P) {
  return (
    <Slider
      id={`${k}.capital`}
      label="Schon angelegt"
      unit="€"
      value={s[k].capital}
      scale={SCALES.capital}
      limit={50000000}
      guess={!s.known.includes(`${k}.capital`)}
      onChange={(capital) => edit.person(k, { capital }, `${k}.capital`)}
      info="Alles, was für später angelegt ist: Depot, ETFs, Fonds, Tagesgeld. Nicht das selbst bewohnte Zuhause und nicht der Notgroschen."
    />
  );
}

export function Rate({ s, k, edit }: P) {
  return (
    <Slider
      id={`${k}.rate`}
      label="Sparen im Monat"
      unit="€"
      value={s[k].rate}
      scale={SCALES.rate}
      guess={!s.known.includes(`${k}.rate`)}
      onChange={(rate) => edit.person(k, { rate }, `${k}.rate`)}
      info="Was jeden Monat für später zurückgelegt wird, zum Beispiel per Sparplan."
    />
  );
}

export function GiftOf({ s, k, edit }: P) {
  const p = s[k];
  const own = k === "p1";
  const last = p.age + s.endAge - s.p1.age - 1;
  return (
    <Toggle
      label="Erbe einrechnen"
      on={p.giftOn}
      onChange={(giftOn) => edit.person(k, { giftOn })}
      info="Ist der Schalter an, zählt das Erbe in allen Ergebnissen mit. Trag nur den eigenen Anteil ein, nach Steuern und in heutiger Kaufkraft, und schätze lieber vorsichtig. Eine Immobilie zählt nur, wenn sie verkauft würde. Die App nimmt an, dass das Geld komplett angelegt wird."
    >
      <Slider label="Eigener Anteil" unit="€" value={p.gift} scale={SCALES.gift} onChange={(gift) => edit.person(k, { gift })} />
      <Slider label={own ? "Dein Alter dabei" : `Alter von ${partnerName(s)} dabei`} unit="Jahre" value={p.giftAge} scale={linear(p.age, last)} limit={last} onChange={(giftAge) => edit.person(k, { giftAge })} />
    </Toggle>
  );
}

/** Was nur manche brauchen. Alles hat einen brauchbaren Ausgangswert. */
export function MoreOf({ s, k, edit }: P) {
  const p = s[k];
  const o = officialOf(s);
  const years = Math.max(0, s.retireAge - s.p1.age);
  const later = Math.min(10, years);
  const parent = { ...toInputs({ ...s, partner: true }).persons[k === "p1" ? 0 : 1]!, children: p.kids };
  const points = childPoints(parent, o);
  return (
    <>
      <Slider
        label="Sparrate jedes Jahr erhöhen"
        unit="%"
        dec={1}
        value={p.growth}
        scale={linear(0, 8, 0.5)}
        limit={20}
        onChange={(growth) => edit.person(k, { growth })}
        hint={
          p.rate > 0 && later > 0
            ? p.growth > 0
              ? `Aus ${eur(p.rate)} im Monat werden in ${later === 1 ? "einem Jahr" : `${later} Jahren`} ${eur(p.rate * Math.pow(1 + p.growth / 100, later))}.`
              : `Es bleibt bei ${eur(p.rate)} im Monat.`
            : undefined
        }
        info="Viele sparen mehr, wenn das Gehalt steigt. Damit die Sparrate ihre Kaufkraft behält, müsste sie so stark steigen wie die Preise."
      />
      {years > 0 && (
        <Toggle
          label="Elternzeit oder Teilzeit geplant"
          on={p.pauseOn}
          onChange={(pauseOn) => edit.person(k, { pauseOn })}
          info="Gilt auch für eine Auszeit. In diesen Jahren rechnet die App mit dem Gehalt und der Sparrate, die hier stehen. Danach geht es mit den normalen Werten weiter."
        >
          <Slider label="Von Alter" unit="Jahre" value={p.from} scale={linear(p.age, Math.max(p.age + 1, p.age + years - 1))} limit={p.age + years} onChange={(from) => edit.person(k, { from, to: Math.max(p.to, from + 1) })} />
          <Slider label="Bis Alter" unit="Jahre" value={p.to} scale={linear(p.from + 1, Math.max(p.from + 2, p.age + years))} limit={p.age + years} onChange={(to) => edit.person(k, { to })} />
          <Slider label="Gehalt im Jahr dann" unit="€" value={p.pauseSalary} scale={SCALES.salary} onChange={(pauseSalary) => edit.person(k, { pauseSalary })} />
          <Slider label="Sparen im Monat dann" unit="€" value={p.pauseRate} scale={SCALES.rate} onChange={(pauseRate) => edit.person(k, { pauseRate })} />
        </Toggle>
      )}
      <Toggle
        label="Rentenpunkte für Kinder"
        hint="Bis zu 3 Punkte je Kind, nur für einen Elternteil."
        on={p.kidsOn}
        onChange={(kidsOn) => edit.person(k, { kidsOn })}
        info="Gilt für Kinder ab Jahrgang 1992. Wer schon gut verdient, bekommt weniger, weil es eine Obergrenze gibt. Bitte nur Kinder zählen, deren Erziehungszeit noch nicht in der Renteninformation steht. Mit Versorgungswerk zählen sie nur, wenn in der gesetzlichen Rente mindestens 5 Beitragsjahre zusammenkommen."
      >
        <Slider
          label="Kinder"
          unit=""
          value={p.kids}
          scale={linear(1, 6)}
          limit={12}
          onChange={(kids) => edit.person(k, { kids })}
          hint={
            !hasClaim(parent)
              ? "Zählt hier nicht: Eine gesetzliche Rente gibt es erst ab 5 Beitragsjahren, ein Kind bringt 3."
              : points < 0.05
                ? "Bringt hier keine Punkte: Mit diesem Gehalt ist die Obergrenze schon erreicht."
                : `Bringt etwa ${nf(points, 1)} Punkte zusätzlich.`
          }
        />
      </Toggle>
      {p.kind === "drv" && (
        <Slider
          label="Versicherungsjahre"
          unit="Jahre"
          value={p.insured ?? insuredGuess(p.age)}
          scale={linear(0, 50)}
          limit={60}
          guess={p.insured === null}
          onGuess={p.insured === null ? undefined : () => edit.person(k, { insured: null })}
          onChange={(insured) => edit.person(k, { insured })}
          info="Ab 35 Versicherungsjahren gibt es die Rente schon ab 63, mit Abschlag. Es zählen auch Schule und Studium ab 17 (bis zu 8 Jahre) und Kindererziehung. Geschätzt zählt die App jedes Jahr ab dem 17. Geburtstag. Mit Lücken: die Zahl aus dem Versicherungsverlauf eintragen, den es kostenlos bei der Deutschen Rentenversicherung gibt."
        />
      )}
      {p.kind === "fund" && (
        <>
          <Slider
            label="Zuwachs je Arbeitsjahr"
            unit="€"
            dec={2}
            value={p.perYear ?? fundEstimate(p.salary, p.age, o)}
            scale={SCALES.gain}
            guess={p.perYear === null}
            onGuess={p.perYear === null ? undefined : () => edit.person(k, { perYear: null })}
            onChange={(perYear) => edit.person(k, { perYear })}
            info="Genauer geht es mit den letzten beiden Mitteilungen des Versorgungswerks: neue Monatsrente minus alte. Diesen Wert nimmt die App dann für jedes weitere Jahr gleich an. Geschätzt sinkt er mit jedem Jahr ein wenig."
          />
          <Slider label="Versorgungswerk zahlt ab" unit="Jahren" value={p.fundStart} scale={linear(60, 72)} limit={75} onChange={(fundStart) => edit.person(k, { fundStart })} info="Meist 67. Früher geht oft mit Abschlägen. Die rechnet die App nicht selbst aus, trag dann die gekürzte Rente ein." />
          <Slider
            label="Abzüge vom Versorgungswerk"
            unit="%"
            value={p.fundCut}
            scale={linear(0, 50)}
            limit={70}
            onChange={(fundCut) => edit.person(k, { fundCut })}
            info="Krankenkasse, Pflege und Steuern. Höher als bei der gesetzlichen Rente, weil gesetzlich Versicherte den Krankenkassenbeitrag hier allein tragen. 27 % sind eine grobe Annahme. Bei privater Krankenversicherung kann es ganz anders sein."
          />
        </>
      )}
      {p.kind !== "drv" && (
        <Slider
          label="Entgeltpunkte von früher"
          unit="Punkte"
          dec={2}
          value={p.oldPoints}
          scale={SCALES.points}
          limit={90}
          onChange={(oldPoints) => edit.person(k, { oldPoints })}
          info="Nur falls vorher in die gesetzliche Rente eingezahlt wurde. Das zählt nur, wenn dort insgesamt mindestens 5 Beitragsjahre zusammenkommen."
        />
      )}
    </>
  );
}

// --- Ruhestand -----------------------------------------------------------------

type S = { s: State; edit: Edit };

export function Retire({ s, edit }: S) {
  const min = Math.max(s.p1.age, 40);
  return (
    <Slider
      id="retireAge"
      label="Ruhestand mit"
      unit="Jahren"
      value={s.retireAge}
      scale={linear(min, Math.max(min + 1, 75))}
      limit={85}
      guess={!s.known.includes("retireAge")}
      onChange={(retireAge) => edit.state({ retireAge }, "retireAge")}
      info={`In diesem Alter hörst du auf zu arbeiten.${s.partner ? " Beide hören im selben Jahr auf. Die Rente beginnt je Person im eigenen Alter." : ""}`}
    />
  );
}

export function Wish({ s, edit, plain }: S & { /** Auf dem Startbild: ohne Sprungziel und ohne "geschätzt". */ plain?: boolean }) {
  return (
    <Slider
      id={plain ? undefined : "wish"}
      label={s.partner ? "Ihr braucht im Monat" : "Du brauchst im Monat"}
      unit="€"
      value={s.wish}
      scale={SCALES.wish}
      guess={!plain && !s.known.includes("wish")}
      onChange={(wish) => edit.state({ wish }, "wish")}
      info={`So viel Geld soll im Ruhestand jeden Monat da sein, nach Steuern und in heutiger Kaufkraft${s.partner ? ", für beide zusammen" : ""}. Denk an Wohnen, Essen, Reisen und Rücklagen für Größeres.${s.healthOn ? " Die Krankenversicherung bis zur Rente rechnet die App extra dazu." : ""}`}
    />
  );
}

export function Change({ s, edit }: S) {
  return (
    <Toggle
      label="Bedarf ändert sich später"
      on={s.changeOn}
      onChange={(changeOn) => edit.state({ changeOn })}
      info="Zum Beispiel weniger, wenn die Kinder aus dem Haus sind oder das Reisen nachlässt, oder mehr, wenn später Miete dazukommt."
    >
      <Slider label={s.partner ? "Ab deinem Alter" : "Ab Alter"} unit="Jahren" value={s.changeAge} scale={linear(s.retireAge + 1, s.endAge - 1)} limit={s.endAge - 1} onChange={(changeAge) => edit.state({ changeAge })} />
      <Slider label="Dann noch" unit="%" value={s.changeTo} scale={linear(40, 140, 5)} limit={300} onChange={(changeTo) => edit.state({ changeTo })} hint={`Das sind ${eur((s.wish * s.changeTo) / 100)} im Monat.`} />
    </Toggle>
  );
}

/** Beitrag je Person im ersten Jahr, in dem jemand selbst zahlt. null = fällt nicht an. */
function healthGuess(f: Fast | null): number | null {
  if (!f) return null;
  const { plan } = f.sim;
  const k = plan.years.findIndex((_, n) => selfInsured(f.inputs, plan.pensions, f.inputs.years + n) > 0);
  if (k < 0) return null;
  return plan.years[k]!.health / selfInsured(f.inputs, plan.pensions, f.inputs.years + k);
}

export function Health({ s, edit, f }: S & { f: Fast | null }) {
  const guess = healthGuess(f);
  return (
    <Toggle
      label="Krankenversicherung bis zur Rente"
      on={s.healthOn}
      onChange={(healthOn) => edit.state({ healthOn })}
      info="Wer vor der Rente aufhört zu arbeiten, zahlt Kranken- und Pflegeversicherung selbst. Die App rechnet das auf euren Bedarf obendrauf, bis die Rente beginnt. Danach steckt der Beitrag in den Abzügen von der Rente. Geschätzt wird der Beitrag gesetzlich Versicherter ohne Job. Wer privat versichert ist, stellt den eigenen Beitrag ein. Schalte es aus, wenn er im Bedarf schon enthalten ist."
    >
      {guess === null ? (
        <p className="py-2 text-[15px] text-soft">Fällt gerade nicht an: Die Rente beginnt gleich zum Ruhestand.</p>
      ) : (
        <Slider
          label="Je Person im Monat"
          unit="€"
          value={s.health ?? Math.round(guess)}
          scale={SCALES.health}
          guess={s.health === null}
          onGuess={s.health === null ? undefined : () => edit.state({ health: null })}
          onChange={(health) => edit.state({ health })}
        />
      )}
    </Toggle>
  );
}

export function EndAge({ s, edit }: S) {
  const min = Math.max(80, s.retireAge + 3);
  return (
    <Slider
      label="Geld soll reichen bis"
      unit="Jahre"
      value={s.endAge}
      scale={linear(min, Math.max(min + 5, 105))}
      limit={110}
      onChange={(endAge) => edit.state({ endAge })}
      info={`${s.partner ? "Gemeint ist dein Alter. " : ""}Plane lieber großzügig: Viele leben länger als der Durchschnitt.`}
    />
  );
}

export function Other({ s, edit }: S) {
  return (
    <Slider
      label="Weitere Einkünfte"
      unit="€"
      value={s.other}
      scale={SCALES.other}
      onChange={(other) => edit.state({ other })}
      info="Regelmäßige Einnahmen ab dem ersten Ruhestandstag, zum Beispiel Miete. Im Monat, nach Steuern und in heutiger Kaufkraft."
    />
  );
}

// --- Annahmen ------------------------------------------------------------------

export function Mood({ s, edit, plain }: S & { plain?: boolean }) {
  return (
    <Slider
      label="Börse und Preise"
      unit=""
      word={moodWord(s.mood)}
      value={s.mood}
      scale={linear(-100, 100, 10)}
      ends={plain ? undefined : ["vorsichtig", "zuversichtlich"]}
      onChange={(mood) => edit.state({ mood })}
      info="Niemand kennt die Zukunft. Vorsichtig heißt: weniger Rendite, höhere Preise und eine kleinere gesetzliche Rente. Wenn der Plan auch dann noch hält, ist er wirklich gut."
    />
  );
}

/** Mittlere Rendite und ein schlechtes Jahr für diesen Aktienanteil. */
function stockHint(s: State, share: number): string {
  const { ret, sd } = market(s.mood, share, share).before;
  const worst = ((1 + ret / 100) * Math.exp(-1.645 * sigma(ret, sd)) - 1) * 100;
  return `Im Schnitt ${nf(ret, 1)} % im Jahr. In einem von 20 Jahren ${worst < 0 ? `${nf(-worst)} % Verlust oder mehr` : `nur ${nf(worst, 1)} % oder weniger`}.`;
}

export function Stocks({ s, edit, later }: S & { later?: boolean }) {
  const key = later ? "stocksLater" : "stocks";
  return (
    <Slider
      id={key}
      label={later ? "Aktien im Ruhestand" : "Aktien bis zum Ruhestand"}
      unit="%"
      value={s[key]}
      scale={linear(0, 100, 5)}
      limit={100}
      guess={!s.known.includes(key)}
      onChange={(v) => edit.state({ [key]: v }, key)}
      hint={stockHint(s, s[key])}
      info={
        later
          ? "Der Aktienanteil steuert Rendite und Risiko zugleich. Viele senken ihn zum Ruhestand, damit ein Börsensturz weniger trifft. Auf Gewinne beim Umschichten fällt dann Steuer an, das ist eingerechnet. Der Rest liegt in Sicherem wie Anleihen, Fest- und Tagesgeld."
          : "Wie viel vom Ersparten in Aktien, Aktienfonds oder ETFs steckt. Der Rest liegt in Sicherem wie Anleihen, Fest- und Tagesgeld. Mehr Aktien bringen im Schnitt mehr, schwanken aber stärker."
      }
    />
  );
}

export function Costs({ s, edit }: S) {
  const o = officialOf(s);
  return (
    <>
      <Slider label="Fondskosten im Jahr" unit="%" dec={2} value={s.ter} scale={linear(0, 2.5, 0.05)} limit={5} onChange={(ter) => edit.state({ ter })} info="Laufende Kosten der Fonds (TER). Breite ETFs liegen oft um 0,2 %, aktive Fonds deutlich höher." />
      <Slider label="Abzüge von der gesetzlichen Rente" unit="%" value={s.cut} scale={linear(0, 40)} limit={60} onChange={(cut) => edit.state({ cut })} info="Kranken- und Pflegeversicherung sowie Steuern auf die Rente. 18 % sind eine grobe Annahme, im Einzelfall kann es deutlich abweichen." />
      <Toggle label="Kirchensteuer" on={s.church} onChange={(church) => edit.state({ church })} info="Mit 8 % Kirchensteuer (Bayern und Baden-Württemberg) steigt die Steuer auf Kursgewinne von 26,375 % auf 27,82 %. In anderen Bundesländern sind es 9 % und damit etwas mehr." />
      <Fold title={`Amtliche Werte ${o.year}`}>
        <p className="pb-2 text-[14px] leading-snug text-soft">Schalten zum Jahreswechsel 2027 von selbst um. Hier ist normalerweise nichts zu tun.</p>
        <Figure label="Rentenwert je Punkt" unit="€" dec={2} value={o.rentenwert} max={200} onChange={(rentenwert) => edit.state({ overrides: { ...s.overrides, rentenwert } })} />
        <Figure label="Durchschnittsentgelt" unit="€" value={o.durchschnittsentgelt} max={300000} onChange={(v) => edit.state({ overrides: { ...s.overrides, durchschnittsentgelt: Math.max(1000, v) } })} />
        <Figure label="Beitragsbemessungsgrenze Rente" unit="€" value={o.bbg} max={600000} onChange={(bbg) => edit.state({ overrides: { ...s.overrides, bbg } })} />
        {Object.keys(s.overrides).length > 0 && (
          <button type="button" onClick={() => edit.state({ overrides: {} })} className="mt-2 min-h-12 w-full rounded-2xl border border-line text-[15px] font-semibold">
            Wieder amtliche Werte nutzen
          </button>
        )}
      </Fold>
    </>
  );
}

export function Name({ s, edit }: S) {
  return <NameField value={s.name} onChange={(name) => edit.state({ name })} />;
}
