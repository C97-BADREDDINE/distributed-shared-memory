import { Component } from "react";
import type { ReactNode } from "react";
import { TraceError } from "../engine/trace.ts";
import { Button } from "./ui/button.tsx";

/** Jamais une moitié d'image : la page entière laisse la place à la cause de l'erreur. */
export function ErrorScreen({ erreur }: { erreur: unknown }) {
  const trace = erreur instanceof TraceError;
  const cause = erreur instanceof Error ? erreur.message : String(erreur);
  return (
    <main role="alert" className="max-w-900 p-24">
      <h1 className="text-title leading-[1.15] font-bold">
        {trace ? "La trace n’a pas pu être chargée" : "Une erreur a interrompu la page"}
      </h1>
      <p className="pt-10">Cause : {cause}</p>
      {!trace && (
        <Button
          variant="link" className="mt-10"
          onClick={() => {
            history.replaceState(null, "", "#t=0");
            location.reload();
          }}
        >
          Rouvrir à 0 s
        </Button>
      )}
    </main>
  );
}

/** React n'offre cette interception que sous forme de classe. */
export class Interception extends Component<{ children: ReactNode }, { arret: { erreur: unknown } | null }> {
  override state: { arret: { erreur: unknown } | null } = { arret: null };
  static getDerivedStateFromError(erreur: unknown) {
    return { arret: { erreur } };
  }
  override render() {
    return this.state.arret ? <ErrorScreen erreur={this.state.arret.erreur} /> : this.props.children;
  }
}
