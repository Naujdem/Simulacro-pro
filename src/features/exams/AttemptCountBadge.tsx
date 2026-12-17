/** Número de veces que se ha hecho completo un simulacro (×1, ×2, ×3…). No muestra nada si nunca se ha hecho. */
export default function AttemptCountBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  const label = count === 1 ? 'Lo has hecho 1 vez' : `Lo has hecho ${count} veces`;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="inline-flex h-6 shrink-0 items-center justify-center rounded-full bg-sky-100 px-2 text-xs font-bold text-sky-600 dark:bg-sky-400/20 dark:text-sky-300"
    >
      ×{count}
    </span>
  );
}
