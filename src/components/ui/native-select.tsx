// D'après shadcn/ui (licence MIT). Retirés : arrondis, ombres, icône lucide.
import { cn } from "cn";
import type { ComponentProps } from "react";

export function NativeSelect({ className, ...props }: ComponentProps<"select">) {
  return (
    <span data-slot="native-select-wrapper" className="relative inline-block">
      <select
        data-slot="native-select"
        className={cn("min-h-24 cursor-pointer appearance-none pr-16", className)}
        {...props}
      />
      <svg
        viewBox="0 0 8 6"
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-2 h-6 w-8 -translate-y-1/2 fill-current"
      >
        <path d="M0 0h8L4 6z" />
      </svg>
    </span>
  );
}

export function NativeSelectOption(props: ComponentProps<"option">) {
  return <option data-slot="native-select-option" {...props} />;
}
