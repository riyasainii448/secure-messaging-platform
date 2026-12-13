"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { AuthError, authApi, type FieldErrors } from "@/lib/auth-api";
import { focusField, validateIdentity, validateOtp, type IdentifierMode } from "@/lib/auth-validation";
import { AuthFrame, ErrorNotice } from "./auth-frame";
import { CodeField, IdentifierFields, ModeSelector } from "./fields";
import { useCooldown } from "./use-cooldown";
import { useFormReady } from "./use-form-ready";

const DEMOS = ["alice", "bob", "charlie", "dana"];

export function LoginForm() {
  const router = useRouter();
  const ready = useFormReady();
  const [mode, setMode] = useState<IdentifierMode>("username");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const { seconds, start } = useCooldown();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || busy.current || seconds) return;
    setNotice("");
    const result = validateIdentity(mode, username, phone);
    const nextErrors = { ...result.errors };
    const otpError = validateOtp(otp);
    if (otpError) nextErrors.otp = otpError;
    setErrors(nextErrors);
    const first = Object.keys(nextErrors)[0];
    if (first) { focusField(first); return; }
    busy.current = true; setPending(true);
    let succeeded = false;
    try {
      await authApi.login({ ...result.identity, otp });
      succeeded = true;
      setOtp("");
      router.replace("/chats");
    } catch (error) {
      if (error instanceof AuthError) {
        if (error.status === 401) { setErrors({ otp: "Invalid credentials. Check the identifier and code." }); focusField("otp"); }
        else if (error.status === 422) { setErrors(error.fields); setNotice(error.message); const field = Object.keys(error.fields)[0]; if (field) focusField(field); }
        else if (error.status === 429) { start(error.retryAfter); setNotice("Too many attempts. Please wait before trying again."); }
        else setNotice(error.message);
      } else setNotice("Sign-in failed. Please retry.");
    } finally { if (!succeeded) { busy.current = false; setPending(false); } }
  }

  return (
    <AuthFrame>
      <div className="intro"><span className="eyebrow">WELCOME BACK</span><h1>Sign in</h1><p>Pick up right where you left off.</p></div>
      <form className="auth-form" onSubmit={submit} method="post" noValidate>
        {!ready && <p role="status" className="field-hint">Getting the form ready…</p>}
        <fieldset className="auth-controls" disabled={!ready || pending}>
        <ModeSelector mode={mode} setMode={(value) => { setMode(value); setErrors({}); setNotice(""); }} />
        <IdentifierFields mode={mode} username={username} phone={phone} setUsername={setUsername} setPhone={setPhone} errors={errors} />
        <CodeField otp={otp} setOtp={setOtp} error={errors.otp} />
        {notice && <ErrorNotice>{notice}</ErrorNotice>}
        <button className="primary-button" disabled={!ready || pending || seconds > 0} type="submit">
          {pending ? "Signing in…" : seconds ? `Retry in ${seconds}s` : "Sign in"}<ArrowRight size={18} aria-hidden="true" />
        </button>
        {pending && <p role="status" className="sr-only">Signing in</p>}
        </fieldset>
      </form>
      <p className="switch-link">New here? <Link href="/register">Create an account</Link></p>
      <details className="demo-picker">
        <summary><span>Try a sample account</span><ChevronDown size={18} aria-hidden="true" /></summary>
        <div className="demo-grid">
          {DEMOS.map((name) => <button key={name} type="button" className="demo-account" disabled={!ready || pending} onClick={() => {
            setMode("username"); setUsername(`demo_${name}`); setErrors({}); setNotice(""); focusField("otp");
          }}><span className="demo-initial">{name[0].toUpperCase()}</span><span><strong>{name[0].toUpperCase() + name.slice(1)}</strong><small>demo_{name}</small></span></button>)}
        </div>
        <p className="field-hint">Choose a sample username and enter the verification code.</p>
      </details>
    </AuthFrame>
  );
}
