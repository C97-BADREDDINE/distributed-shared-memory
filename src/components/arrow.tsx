// Les deux polices n'ont pas de flèche : elle est dessinée, jamais écrite.
export function Arrow({ label, left = false }: { label: string; left?: boolean }) {
  return (
    <svg
      viewBox="0 0 16 10"
      role="img"
      aria-label={label}
      className={`inline-block h-10 w-16 fill-none stroke-current stroke-2 ${left ? "-scale-x-100" : ""}`}
    >
      <path d="M0 5h14M10 1l4 4-4 4" />
    </svg>
  );
}
