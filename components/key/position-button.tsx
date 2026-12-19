"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { IconCoche, IconLieu } from "@/components/icons";
import { PLACE } from "@/lib/key-order/copy";
import { parsePosition } from "@/lib/key-order/delivery";

/**
 * « Ajouter ma position » : un seul geste, facultatif. Le téléphone demande l'autorisation ; un refus, un
 * navigateur qui ne sait pas faire ou une position inutilisable ne bloquent jamais la commande. La
 * position part dans le champ caché « position » et n'est demandée que si le client touche le bouton.
 */
export function PositionButton() {
  const [position, setPosition] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "failed">("idle");

  function locate() {
    if (!("geolocation" in navigator)) {
      setStatus("failed");
      return;
    }
    setStatus("loading");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const value = `${coords.latitude.toFixed(6)},${coords.longitude.toFixed(6)}`;
        if (!parsePosition(value)) {
          setStatus("failed");
          return;
        }
        setPosition(value);
        setStatus("idle");
      },
      () => setStatus("failed"),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <input type="hidden" name="position" value={position} />
      {position ? (
        <div className="border-success bg-success-bg text-success-text flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border px-4 py-2 text-sm">
          <p className="flex min-h-11 items-center gap-2 font-semibold">
            <IconCoche size={18} />
            {PLACE.done}
          </p>
          <button
            type="button"
            onClick={() => setPosition("")}
            className="min-h-11 font-medium underline underline-offset-4"
          >
            {PLACE.remove}
          </button>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          onClick={locate}
          disabled={status === "loading"}
          className="min-h-12 w-full sm:w-fit"
        >
          <IconLieu size={18} />
          {status === "loading" ? PLACE.loading : PLACE.button}
        </Button>
      )}
      <p className="text-ink-faint text-xs" aria-live="polite">
        {status === "failed" ? PLACE.failed : position ? "" : PLACE.hint}
      </p>
    </div>
  );
}
