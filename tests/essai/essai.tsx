// Composants de base, hors du site : Journal, Filtre et vitesse n'y sont pas encore actifs.
import { createRoot } from "react-dom/client";
import { Checkbox } from "../../src/components/ui/checkbox.tsx";
import { NativeSelect, NativeSelectOption } from "../../src/components/ui/native-select.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../src/components/ui/tabs.tsx";
import "../../src/theme.css";

createRoot(document.getElementById("root")!).render(
  <main>
    <Tabs defaultValue="diagramme">
      <TabsList aria-label="Vue">
        <TabsTrigger value="diagramme">Diagramme</TabsTrigger>
        <TabsTrigger value="journal">Journal</TabsTrigger>
      </TabsList>
      <TabsContent value="diagramme">Contenu de l'onglet Diagramme</TabsContent>
      <TabsContent value="journal">Contenu de l'onglet Journal</TabsContent>
    </Tabs>
    <label>
      vitesse{" "}
      <NativeSelect defaultValue="1">
        <NativeSelectOption value="1">×1</NativeSelectOption>
        <NativeSelectOption value="2">×2</NativeSelectOption>
      </NativeSelect>
    </label>
    <label>
      <Checkbox defaultChecked /> INVALIDATE_ACK
    </label>
  </main>,
);
