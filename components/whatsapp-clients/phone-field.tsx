"use client";

import { useState } from "react";
import { fieldClasses } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  AFRICAN_COUNTRIES,
  PHONE_DIAL_CODES,
  canonicalPhone,
  parseTypedPhone,
  type AfricanCountry,
} from "@/lib/phone";

const OPTIONS = AFRICAN_COUNTRIES.map((country) => ({
  value: country,
  label: PHONE_DIAL_CODES[country]
    ? `${country} (${PHONE_DIAL_CODES[country]})`
    : "Autre pays (tapez l'indicatif)",
}));

function split(value: string): { country: AfricanCountry; local: string } {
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
 * Téléphone d'un client WhatsApp : on CHOISIT LE PAYS, puis on tape le numéro. Le code du pays
 * (« +226 ») reste affiché devant le numéro, y compris sur mobile. La valeur remontée est au format
 * « +226 70123456 », celui que la base attend. Même logique que le champ partagé du site (un numéro
 * collé avec son indicatif ne reçoit pas l'indicatif du pays une seconde fois), mais une mise en page
 * faite pour la saisie rapide sur téléphone : le pays sur toute la largeur, puis le numéro.
 */
export function PhoneField({
  id,
  value,
  onChange,
  required,
  invalid,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  invalid?: boolean;
}) {
  const initial = split(value);
  const [country, setCountry] = useState<AfricanCountry>(initial.country);
  const [local, setLocal] = useState(initial.local);
  const dial = PHONE_DIAL_CODES[country];

  const emit = (nextCountry: AfricanCountry, nextLocal: string) => {
    const code = PHONE_DIAL_CODES[nextCountry];
    onChange(code ? `${code} ${nextLocal}`.trim() : nextLocal.trim());
  };

  return (
    <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-[15rem_minmax(0,1fr)]">
      <Select
        value={country}
        onChange={(event) => {
          const next = event.target.value as AfricanCountry;
          setCountry(next);
          emit(next, local);
        }}
        aria-label="Pays du numéro"
      >
        {OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
      <div className="relative min-w-0">
        {dial ? (
          <span
            aria-hidden
            className="text-ink-soft pointer-events-none absolute inset-y-0 left-3 flex items-center text-base font-medium"
          >
            {dial}
          </span>
        ) : null}
        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={local}
          onChange={(event) => {
            const parsed = parseTypedPhone(country, event.target.value);
            setCountry(parsed.country);
            setLocal(parsed.local);
            emit(parsed.country, parsed.local);
          }}
          placeholder={dial ? "70 00 00 00" : "Ex. +33 6 12 34 56 78"}
          required={required}
          aria-invalid={invalid}
          className={cn(fieldClasses, "w-full min-w-0", dial ? "pl-16" : "")}
        />
      </div>
    </div>
  );
}
