import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ErrorScreen, Interception } from "./components/ErrorScreen.tsx";
import "./theme.css";

// Le texte de chargement reste affiché tant que les deux polices ne sont pas prêtes.
async function demarrer() {
  await Promise.allSettled([
    document.fonts.load('400 16px "Atkinson Next"'),
    document.fonts.load('400 16px "Atkinson Mono"'),
  ]);
  const racine = createRoot(document.getElementById("root")!);
  try {
    // La trace est vérifiée pendant cet import : une trace invalide s'arrête ici.
    const { App } = await import("./App.tsx");
    racine.render(
      <StrictMode>
        <Interception>
          <App />
        </Interception>
      </StrictMode>,
    );
  } catch (erreur) {
    racine.render(<ErrorScreen erreur={erreur} />);
  }
}

void demarrer();
