// D'après shadcn/ui (licence MIT). Retirés : arrondis, ombres, variantes inutiles.
import { cn } from "cn";
import { Tabs as TabsPrimitive } from "radix-ui";
import type { ComponentProps } from "react";

export function Tabs(props: ComponentProps<typeof TabsPrimitive.Root>) {
  return <TabsPrimitive.Root data-slot="tabs" {...props} />;
}

export function TabsList({ className, ...props }: ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List data-slot="tabs-list" className={cn("inline-flex gap-22", className)} {...props} />
  );
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "relative min-h-24 cursor-pointer border-b-3 border-transparent data-[state=active]:border-ink data-[state=active]:font-bold before:absolute before:inset-x-0 before:-top-2 before:-bottom-5 before:content-['']",
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({ children, ...props }: ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content data-slot="tabs-content" {...props} asChild>
      {/* Radix écrit ici une durée d'animation au premier affichage. Rien n'est animé. */}
      <div style={{ animationDuration: undefined }}>{children}</div>
    </TabsPrimitive.Content>
  );
}
