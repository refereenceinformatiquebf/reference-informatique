"use client";

import { useState } from "react";
import { fieldClasses } from "./input";
import { Select } from "./select";
import { cn } from "@/lib/utils";
import {
  AFRICAN_COUNTRIES,
  PHONE_DIAL_CODES,
  canonicalPhone,
  parseTypedPhone,
  type AfricanCountry,
} from "@/lib/phone";

const DIAL_OPTIONS = AFRICAN_COUNTRIES.map((country) => ({
  value: country,
  label: PHONE_DIAL_CODES[country]
    ? `${country} (${PHONE_DIAL_CODES[country]})`
    : "Autre pays",
}));

/** Déduit l'indicatif + le numéro local depuis une valeur brute (profil existant, etc.) */
function splitValue(value: string): { country: AfricanCountry; local: string } {
  const trimmed = canonicalPhone(value);
  if (!trimmed) return { country: "Burkina Faso", local: "" };
  for (const [country, code] of Object.entries(PHONE_DIAL_CODES)) {
    if (code && trimmed.startsWith(code)) {
      return {
        country: country as AfricanCountry,
        local: trimmed.slice(code.length).trim(),
      };
    }
  }
  return { country: "Autre", local: trimmed };
}

/**
 * Indicatif + numéro local, combinés en un seul champ stocké au format
 * « +226 70000000 » — remplace un champ téléphone libre : le pays du client
 * se déduit ensuite de ce numéro (voir lib/phone.ts countryFromPhone),
 * jamais d'un champ « Pays » séparé qui pourrait le contredire.
 *
 * Mise en page : le pays sur toute la largeur du champ, puis le numéro avec son
 * indicatif affiché devant. Un sélecteur étroit à côté du numéro coupait les noms
 * (« Burkina », « Congo-B »…) : le client doit lire le nom complet de son pays.
 */
export function PhoneInput({
  id,
  value,
  onChange,
  required,
  placeholder,
  "aria-invalid": ariaInvalid,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  placeholder?: string;
  "aria-invalid"?: boolean;
}) {
  const initial = splitValue(value);
  const [country, setCountry] = useState<AfricanCountry>(initial.country);
  const [local, setLocal] = useState(initial.local);

  const dialCode = PHONE_DIAL_CODES[country];

  const emit = (nextCountry: AfricanCountry, nextLocal: string) => {
    const code = PHONE_DIAL_CODES[nextCountry];
    onChange(code ? `${code} ${nextLocal}`.trim() : nextLocal.trim());
  };

  return (
    <div className="grid min-w-0 grid-cols-1 gap-2">
      <Select
        value={country}
        onChange={(event) => {
          const next = event.target.value as AfricanCountry;
          setCountry(next);
          emit(next, local);
        }}
        aria-label="Indicatif du pays"
      >
        {DIAL_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </Select>
      <div className="relative min-w-0">
        {dialCode ? (
          <span
            aria-hidden
            className="text-ink-soft pointer-events-none absolute inset-y-0 left-3 flex items-center text-base font-medium"
          >
            {dialCode}
          </span>
        ) : null}
        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={local}
          onChange={(event) => {
            // Un numéro collé ou retapé avec son indicatif (+226…, 00226…, 226…)
            // ne doit pas recevoir l'indicatif du sélecteur une seconde fois.
            const parsed = parseTypedPhone(country, event.target.value);
            setCountry(parsed.country);
            setLocal(parsed.local);
            emit(parsed.country, parsed.local);
          }}
          placeholder={
            placeholder ?? (dialCode ? "70 00 00 00" : "Ex. +33 6 12 34 56 78")
          }
          required={required}
          aria-invalid={ariaInvalid}
          className={cn(
            fieldClasses,
            "w-full min-w-0",
            dialCode ? "pl-16" : "",
          )}
        />
      </div>
    </div>
  );
}
