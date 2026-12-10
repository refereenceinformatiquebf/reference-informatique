"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

/** Copie un texte dans le presse-papiers ; confirme à l'écran, sans rien envoyer nulle part. */
export function CopyButton({
  text,
  label,
  variant = "outline",
  size = "sm",
}: {
  text: string;
  label: string;
  variant?: "outline" | "ghost" | "primary";
  size?: "sm" | "md";
}) {
  const [state, setState] = useState<"idle" | "done" | "error">("idle");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("done");
    } catch {
      setState("error");
    }
    setTimeout(() => setState("idle"), 2000);
  };
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={() => void copy()}
    >
      {state === "done"
        ? "Copié"
        : state === "error"
          ? "Copie impossible"
          : label}
    </Button>
  );
}
