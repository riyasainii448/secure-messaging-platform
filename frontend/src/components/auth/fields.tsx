"use client";
import Image from "next/image";
import type { ReactNode } from "react";
import type { FieldErrors } from "@/lib/auth-api";
import type { IdentifierMode } from "@/lib/auth-validation";

export function ModeSelector({ mode, setMode }: { mode: IdentifierMode; setMode: (mode: IdentifierMode) => void }) {
  return (
    <fieldset className="mode-fieldset">
      <legend className="sr-only">Identifier method</legend>
      <div className="mode-selector">
        {(["username", "phone_number"] as const).map((value) => (
          <label key={value} className={mode === value ? "mode active" : "mode"}>
            <input type="radio" name="identifier-method" value={value} checked={mode === value} onChange={() => setMode(value)} />
            {value === "username" ? "Username" : "Phone number"}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && <p id={`${id}-hint`} className="field-hint">{hint}</p>}
      {error && <p id={`${id}-error`} className="field-error" role="alert">{error}</p>}
    </div>
  );
}

export function IdentifierFields({ mode, username, phone, setUsername, setPhone, errors, both = false }: {
  mode: IdentifierMode; username: string; phone: string; setUsername: (value: string) => void;
  setPhone: (value: string) => void; errors: FieldErrors; both?: boolean;
}) {
  return (
    <>
      {(mode === "username" || both) && <Field id="username" label="Username" hint="3–64 characters, using letters, digits, periods, hyphens or underscores" error={errors.username}>
        <input id="username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} value={username}
          onChange={(e) => setUsername(e.target.value)} aria-invalid={!!errors.username}
          aria-describedby={`username-hint${errors.username ? " username-error" : ""}`} placeholder="Your username" />
      </Field>}
      {(mode === "phone_number" || both) && <Field id="phone_number" label="Phone number" hint="Use a 10-digit Indian number or include the international country code (e.g. +91)." error={errors.phone_number}>
        <input id="phone_number" name="phone_number" type="tel" autoComplete="tel" value={phone}
          onChange={(e) => setPhone(e.target.value)} aria-invalid={!!errors.phone_number}
          aria-describedby={`phone_number-hint${errors.phone_number ? " phone_number-error" : ""}`} placeholder="+91 90000 00000" />
      </Field>}
    </>
  );
}

export function CodeField({ otp, setOtp, error }: { otp: string; setOtp: (value: string) => void; error?: string }) {
  return (
    <Field id="otp" label="Verification code" hint="Verification uses a fixed code (123456 by default). No SMS is sent." error={error}>
      <input id="otp" name="otp" type="text" inputMode="numeric" autoComplete="off" maxLength={6}
        className="code-input" value={otp} onChange={(e) => setOtp(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
        aria-invalid={!!error} aria-describedby={`otp-hint${error ? " otp-error" : ""}`} placeholder="000000" />
    </Field>
  );
}

export const AVATARS = Array.from({ length: 6 }, (_, i) => `/avatars/avatar-${i + 1}.svg`);
export function Avatar({ name, path, size = 44 }: { name: string; path: string | null; size?: number }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]?.toUpperCase()).join("") || "?";
  return AVATARS.includes(path ?? "") ? (
    <Image className="avatar" src={path!} alt="" width={size} height={size} unoptimized />
  ) : <span className="avatar initials" style={{ width: size, height: size, fontSize: size * .34 }} aria-hidden="true">{initials}</span>;
}
