import * as P from "./src/lib/pension"; import * as S from "./src/lib/sim"; import {withSalarySwitch,withCapital} from "./src/lib/coast";
let seed=11;const R=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff},ri=(a:number,b:number)=>Math.floor(a+R()*(b-a+1));const base=P.DEFAULT_INPUTS;
function rnd():P.Inputs{const pers=()=>{const c=ri(0,6)*ri(0,80000);return{age:ri(22,62),salary:ri(0,150000),ep:ri(0,40),capital:c,gain:Math.floor(c*R()),rate:ri(0,30)*100,growth:ri(0,4),salaryAfter:R()<.5?null:ri(0,120000)}};return{...base,p1:pers(),p2:pers(),partner:R()<.5,years:ri(0,40),duration:ri(5,40),wish:ri(8,70)*100,otherIncome:ri(0,5)*100,ter:R(),deductions:ri(0,30),kest:R()<.8,teilfreistellung:R()<.5,kirchensteuer:R()<.5,taxMode:R()<.6?"A":"B",mcSdAcc:ri(0,30),mcSdWd:ri(0,20)}}
// Gegenprobe: jeder Lauf einzeln mit den Monatsfunktionen accumulate/withdraw
let bad=0,n=0,tests={erfolg:0,stop:0,coast:0,extra:0,kapital:0};
const ref=(i:P.Inputs,sc:P.Scenario,o:any={})=>{let ok=0;for(let r=0;r<S.RUNS;r++){const x=S.runReturns(i,sc,r);const a=P.accumulate(i,sc,{annualReturns:x.acc,...o});P.setContributionShare(a.real>0?Math.min(1,a.realContributions/a.real):0);if(P.withdraw(a.real,i,sc,{annualReturns:x.wd,collectPath:false}).depletedMonth===null)ok++}return ok/S.RUNS*100};
for(let t=0;t<14;t++){const i=rnd(),sc=P.SCENARIOS[t%3]!;for(const o of [{}, {stopYear:Math.floor(i.years/2)},{extraRate:350}]){const a=S.simulate(i,sc,o).success,b=ref(i,sc,o);tests.erfolg++;if(Math.abs(a-b)>0.051){bad++;console.log("ABWEICHUNG",a,b,i.taxMode,o)}}}
const ok=(x:number)=>Math.round(x)>=S.TARGET;
for(let t=0;t<250;t++){const i=rnd(),sc=P.SCENARIOS[t%3]!;let k:number|null=null;for(let y=0;y<=i.years;y++)if(ok(S.simulate(withSalarySwitch(i,y),sc,{stopYear:y}).success)){k=y;break}
 const c=S.coastAge(i,sc);tests.coast++;if(c.stopYear!==k){bad++;console.log("COAST",c.stopYear,k,i.taxMode,i.p1.salaryAfter,i.p1.salary)}
 const e=S.extraRateForTarget(i,sc);tests.extra++;if(e&&(!ok(S.simulate(i,sc,{extraRate:e}).success)||ok(S.simulate(i,sc,{extraRate:e-10}).success))){bad++;console.log("EXTRA",e)}
 const K=S.capitalNeededToday(i,sc),have=i.p1.capital+(i.partner?i.p2.capital:0);tests.kapital++;if((c.stopYear===0)!==(have>=K)&&Math.abs(have-K)>300){bad++;console.log("KAPITAL",have,K,c.stopYear,i.taxMode)}}
console.log({...tests,fehler:bad});
const sc=P.SCENARIOS[1]!;const f=S.simulate(base,sc,{fan:true}),c=P.computeScenario(base,sc);console.log("Median bei Ruhestand",Math.round(f.fan[32]!.p50),"Karte",Math.round(c.acc.real));
for(const [n,i] of [["Basis",base],["541",{...base,p1:{...base.p1,rate:541}}],["600",{...base,p1:{...base.p1,rate:600}}],["800",{...base,p1:{...base.p1,rate:800}}]] as [string,P.Inputs][]){const r=P.computeScenario(i,sc);console.log(n,"Deckung",r.coverage.toFixed(1),"Erfolg",S.simulate(i,sc).success.toFixed(1),"extra",S.extraRateForTarget(i,sc),"Coast",S.coastAge(i,sc).stopAge,"heute",S.capitalNeededToday(i,sc))}
console.log(S.levers(base,sc),"andere Szenarien",P.SCENARIOS.map(s=>S.simulate(base,s).success));
console.log("Schwankung",[0,15,30,45,60,90].map(x=>S.simulate({...base,mcSdAcc:x},sc).success.toFixed(1)).join(" "));
for(const m of ["A","B"] as const){const i={...base,partner:true,years:33,taxMode:m};const t=performance.now();S.simulate(i,sc,{fan:true});S.levers(i,sc);S.extraRateForTarget(i,sc);S.coastAge(i,sc);console.log("ms Variante",m,Math.round(performance.now()-t))}
