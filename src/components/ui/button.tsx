// D'après shadcn/ui (licence MIT). Retirés : arrondis, ombres, variantes inutiles.
import { cn } from "cn";
import type { ComponentProps } from "react";

const styles = {
  icon: "size-28",
  // La zone cliquable dépasse le texte : 24 px même à la plus petite échelle.
  link: "relative min-h-24 underline underline-offset-4 before:absolute before:inset-x-0 before:-inset-y-2 before:content-['']",
};

export function Button({
  className,
  variant = "icon",
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof styles }) {
  return (
    <button
      type="button"
      data-slot="button"
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap disabled:cursor-default disabled:text-ink-3",
        styles[variant],
        className,
      )}
      {...props}
    />
  );
}
