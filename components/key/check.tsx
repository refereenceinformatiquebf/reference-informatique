import { IconCoche } from "@/components/icons";

/** Puce « coche » des listes des pages de la clé. */
export function Check({ light }: { light?: boolean }) {
  return (
    <span
      aria-hidden
      className={`mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full ${
        light ? "bg-white/15 text-white" : "bg-success-bg text-success-text"
      }`}
    >
      <IconCoche size={13} />
    </span>
  );
}
