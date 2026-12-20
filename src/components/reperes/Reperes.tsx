import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { ETATS, MESSAGES, PROVENANCE, QUESTIONS, REGLES_CITEES, SCENARIO } from "../../data/reperes.ts";
import { trace } from "../../data/site.ts";
import { adresseDe, messagesDe, secondes } from "../../layout/reperes.ts";
import { Arrow } from "../arrow.tsx";
import { Cell } from "../simulation/Cell.tsx";
import { REGLES } from "../simulation/rules.ts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table.tsx";
import { Network } from "./Network.tsx";

const p = trace.params;
/** Tableau 1. */
const PARAMETRES: [string, string][] = [
  ["K", String(p.K)], ["d1", secondes(p.d1!)], ["tHint", secondes(p.tHint!)],
  ["d2", secondes(p.d2!)], ["d3", secondes(p.d3!)], ["tCrash", secondes(p.tCrash!)],
  ["d4", secondes(p.d4!)], ["pingTimeout", secondes(p.pingTimeout!)], ["dTest", secondes(p.dTest!)],
  ["opTimeout", secondes(p.opTimeout!)], ["invalidateTimeout", secondes(p.invalidateTimeout!)], ["redirectTTL", String(p.redirectTTL)],
  ["replicatedNode", String(p.replicatedNode)], ["backupNode", String(p.backupNode)], ["sim-time-limit", secondes(p.simTimeLimit!)],
];
const messages = messagesDe(trace);
const total = messages.reduce((n, m) => n + m.nombre, 0);

/** Ce qui ne change pas avec le temps. Une page ordinaire, qui défile. */
export function Reperes({ t, arrivee }: { t: number; /** Faux si la page s'est ouverte ici. */ arrivee: boolean }) {
  const titre = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!arrivee) return;
    scrollTo(0, 0);
    titre.current!.focus({ preventScroll: true });
  }, [arrivee]);
  return (
    <main data-reperes="" className="mx-auto max-w-1366 px-24 pb-40">
      <header className="flex flex-wrap items-baseline justify-between gap-x-24 pt-20 pb-18">
        <h1 ref={titre} tabIndex={-1} className="text-title leading-[1.15] font-bold outline-none">Repères</h1>
        <Lien href={adresseDe(Math.floor(t))}>Retour à la simulation</Lien>
      </header>

      <Section titre="Réseau" source="rapport, § 2">
        <div className="flex flex-wrap gap-x-56 gap-y-20">
          <div className="max-w-full overflow-x-auto">
            <Network />
          </div>
          <div className="min-w-0 flex-[1_1_calc(260*var(--u))]">
            <p>
              Un serveur et six nœuds, reliés par 21 liens de {trace.linkDelay} ms. Plus un trait est épais, plus il est
              passé de messages sur ce lien pendant la simulation : {total} en tout. Les quatre liens en pointillé n’en ont
              porté aucun.
            </p>
            <dl className="grid grid-cols-[repeat(auto-fill,minmax(calc(180*var(--u)),1fr))] gap-x-12 gap-y-8 pt-18 text-small">
              {PARAMETRES.map(([nom, valeur]) => (
                <div key={nom} className="flex gap-8">
                  <dt className="font-mono text-ink-3">{nom}</dt>
                  <dd data-parametre={nom} className="font-bold">{valeur}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </Section>

      <Section titre="Scénario" source="rapport, tableau 7">
        <Defile>
          <Table className="w-full min-w-900" data-scenario="">
            <TableHeader className="sr-only">
              <tr>
                <th scope="col">instant</th>
                <th scope="col">événement observé</th>
                <th scope="col">résultat</th>
              </tr>
            </TableHeader>
            <TableBody>
              {SCENARIO.map((s) => (
                <TableRow key={s.evenement} className="border-0">
                  <TableCell className="h-28 w-126 whitespace-nowrap">
                    <span className="flex gap-14">
                      {s.liens.map(([instant, texte]) => (
                        <Lien key={instant} href={adresseDe(instant)}>{texte}</Lien>
                      ))}
                    </span>
                  </TableCell>
                  <TableCell className="h-28"><Fleches texte={s.evenement} /></TableCell>
                  <TableCell className="h-28 pr-0">{s.resultat}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Defile>
        {PROVENANCE.map((texte) => (
          <p key={texte} className="max-w-1050 pt-10 text-ink-2">{texte}</p>
        ))}
      </Section>

      <Section titre="Règles" source="rapport, § 1.1 et 8.1">
        <ul className="grid gap-18">
          {REGLES_CITEES.map((r) => (
            <li
              key={r.regle} data-citee={r.regle}
              className="grid gap-x-20 gap-y-4 min-[900px]:grid-cols-[calc(220*var(--u))_1fr_calc(230*var(--u))]"
            >
              <div className="flex items-baseline gap-10">
                <span className={`size-16 shrink-0 translate-y-2 ${REGLES[r.regle].fond}`} />
                <div>
                  <h3 className="font-bold">{REGLES[r.regle].nom}</h3>
                  {r.sujet && <p className="text-small text-ink-2">{r.sujet}</p>}
                </div>
              </div>
              <p>{r.citation}</p>
              <div className="-mt-3"><Moments moments={r.moments} /></div>
            </li>
          ))}
        </ul>
      </Section>

      <Section titre="États d’une case" source="rapport, tableaux 3 et 4">
        <dl className="grid gap-y-10">
          {ETATS.map(({ etat, sens }) => (
            <div key={etat} className="grid gap-x-20 min-[900px]:grid-cols-[calc(220*var(--u))_1fr]">
              <dt className="flex items-center gap-10 font-mono text-small">
                <svg viewBox="0 0 20 20" aria-hidden="true" className="size-20 shrink-0">
                  <Cell aspect={etat === "replicaData" ? "REPLIQUE" : etat} x={10} y={10} w={20} h={20} />
                </svg>
                {etat}
              </dt>
              <dd>{sens}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section titre="Messages" source="rapport, tableau 6">
        <Defile>
          <Table className="w-full min-w-1020 text-small" data-messages="">
            <TableHeader className="text-ink-3">
              <TableRow>
                {["message", "n°", "émetteur et récepteur", "champs utiles", "rôle"].map((nom) => (
                  <TableHead key={nom} scope="col" className="pr-16 font-normal whitespace-nowrap">{nom}</TableHead>
                ))}
                <TableHead scope="col" className="pr-16 text-right font-normal">nombre</TableHead>
                <TableHead scope="col" className="pr-0 text-right font-normal whitespace-nowrap">première arrivée</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {messages.map(({ type, nombre, premiere, champs }) => {
                const [numero, trajet, role] = MESSAGES[type];
                return (
                  <TableRow key={type}>
                    <TableHead scope="row" className="pr-16 font-mono">{type}</TableHead>
                    <TableCell className="pr-16 text-ink-3">{numero}</TableCell>
                    <TableCell className="pr-16 whitespace-nowrap"><Fleches texte={trajet} /></TableCell>
                    <TableCell className="pr-16 font-mono whitespace-nowrap">{champs}</TableCell>
                    <TableCell className="pr-16 whitespace-nowrap">{role}</TableCell>
                    <TableCell className="pr-16 text-right font-bold">{nombre}</TableCell>
                    <TableCell className="pr-0 text-right">
                      <Lien href={adresseDe(premiere)}>{secondes(premiere)}</Lien>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Defile>
      </Section>

      <Section titre="Questions de réflexion" source="rapport, § 10">
        <ol className="grid gap-18">
          {QUESTIONS.map((q, i) => (
            <li key={q.titre} className="grid grid-cols-[calc(30*var(--u))_1fr]">
              <span className="font-bold">{"abc"[i]})</span>
              <div>
                <div className="flex flex-wrap items-baseline gap-x-18">
                  <h3 className="font-bold">{q.titre}</h3>
                  <span className="text-small text-ink-2">{q.simule}</span>
                  <Moments moments={q.moments} />
                </div>
                <p>{q.citation}</p>
                <p className="text-ink-2">{q.reponse}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>
    </main>
  );
}

function Section({ titre, source, children }: { titre: string; source: string; children: ReactNode }) {
  return (
    <section
      aria-label={titre}
      className="grid gap-x-20 gap-y-12 border-t border-hairline py-16 min-[900px]:grid-cols-[calc(190*var(--u))_minmax(0,1fr)]"
    >
      <div>
        <h2 className="text-rule leading-[1.2] font-bold">{titre}</h2>
        <p className="text-small text-ink-3">{source}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/** Un tableau plus large que la fenêtre défile seul. */
const Defile = ({ children }: { children: ReactNode }) => <div className="-m-4 overflow-x-auto p-4">{children}</div>;

const Lien = ({ href, children }: { href: string; children: ReactNode }) => (
  <a
    href={href}
    // « 0 s » est étroit : la zone cliquable le dépasse de chaque côté.
    className="relative inline-flex min-h-26 items-center text-small whitespace-nowrap underline underline-offset-4 before:absolute before:-inset-x-4 before:inset-y-0 before:content-['']"
  >
    {children}
  </a>
);

function Moments({ moments }: { moments: [string, number][] }) {
  if (!moments.length) return null;
  return (
    <span className="flex flex-wrap items-start gap-x-16">
      {moments.map(([chapitre, t]) => (
        <Lien key={t} href={adresseDe(t)}>{chapitre}, {secondes(t)}</Lien>
      ))}
    </span>
  );
}

/** « → » manque dans les polices : il est dessiné. */
function Fleches({ texte }: { texte: string }) {
  const [avant, apres] = texte.split(" → ");
  return apres === undefined ? avant : <>{avant} <Arrow label="vers" /> {apres}</>;
}
