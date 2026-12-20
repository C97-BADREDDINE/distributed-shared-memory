// D'après shadcn/ui (licence MIT). Retirés : arrondis, ombres, icône lucide.
import { cn } from "cn";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import type { ComponentProps } from "react";

export function Checkbox({ className, ...props }: ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "inline-grid size-14 shrink-0 cursor-pointer place-content-center border border-ink data-[state=checked]:bg-ink data-[state=checked]:text-paper",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator data-slot="checkbox-indicator">
        <svg viewBox="0 0 14 14" aria-hidden="true" className="size-12 fill-none stroke-current stroke-2">
          <path d="M3 7l3 3 5.5-7" />
        </svg>
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}
