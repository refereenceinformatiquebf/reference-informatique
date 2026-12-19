import Image from "next/image";
import { MODULE_TILES } from "@/lib/key-order/copy";

/** Pastille d'une formation de la clé : son logo, ou un sigle sur couleur quand il n'y en a pas. */
export function ModuleTile({ name }: { name: string }) {
  const tile = MODULE_TILES[name] ?? {
    glyph: name.slice(0, 2).toUpperCase(),
    background: "#1565C0",
  };
  if (tile.image) {
    return (
      <span
        aria-hidden
        className="border-line inline-flex size-14 shrink-0 overflow-hidden rounded-xl border bg-white shadow-sm"
      >
        {/* Déjà à la bonne taille et en WebP : servie telle quelle. */}
        <Image
          src={tile.image}
          alt=""
          width={56}
          height={56}
          unoptimized
          className="size-full object-cover"
        />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className="font-display inline-flex size-14 shrink-0 items-center justify-center rounded-xl text-[0.9375rem] font-extrabold tracking-tight text-white shadow-sm"
      style={{ background: tile.background }}
    >
      {tile.glyph}
    </span>
  );
}
