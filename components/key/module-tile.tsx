import { MODULE_TILES } from "@/lib/key-order/copy";

/** Pastille colorée d'une formation de la clé : une lettre ou un sigle, reconnaissable d'un coup d'œil. */
export function ModuleTile({ name }: { name: string }) {
  const tile = MODULE_TILES[name] ?? {
    glyph: name.slice(0, 2).toUpperCase(),
    background: "#1565C0",
  };
  return (
    <span
      aria-hidden
      className="font-display inline-flex size-12 shrink-0 items-center justify-center rounded-xl text-[0.9375rem] font-extrabold tracking-tight text-white shadow-sm"
      style={{ background: tile.background }}
    >
      {tile.glyph}
    </span>
  );
}
