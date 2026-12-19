import { IconCoche } from "@/components/icons";

/** Puce « coche » des listes des pages de la clé. */
export function Check() {
  return (
    <span
      aria-hidden
      className="bg-success-bg text-success-text mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full"
    >
      <IconCoche size={13} />
    </span>
  );
}
