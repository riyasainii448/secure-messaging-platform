"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { AuthError, authApi, type FieldErrors } from "@/lib/auth-api";
import { focusField, validateIdentity, validateName, validateOtp, type IdentifierMode } from "@/lib/auth-validation";
import { AuthFrame, ErrorNotice } from "./auth-frame";
import { Avatar, AVATARS, CodeField, Field, IdentifierFields, ModeSelector } from "./fields";
import { useCooldown } from "./use-cooldown";
import { useFormReady } from "./use-form-ready";

const STEPS = ["Phone / username", "Verification", "Profile"];
type Step = 1 | 2 | 3;

export function RegisterForm() {
  const router = useRouter();
  const ready = useFormReady();
  const [step, setStep] = useState<Step>(1);
  const [mode, setMode] = useState<IdentifierMode>("phone_number");
  const [both, setBoth] = useState(false);
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const { seconds, start } = useCooldown();

  function go(target: Step, nextErrors: FieldErrors = {}, message = "") {
    setStep(target); setErrors(nextErrors); setNotice(message);
    focusField(Object.keys(nextErrors)[0] ?? "registration-title");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || busy.current || seconds) return;
    setNotice("");
    const { identity, errors: identityErrors } = validateIdentity(mode, username, phone, both);
    if (step === 1) {
      if (Object.keys(identityErrors).length) { setErrors(identityErrors); focusField(Object.keys(identityErrors)[0]); return; }
      go(2); return;
    }
    if (step === 2) {
      const error = validateOtp(otp);
      if (error) { setErrors({ otp: error }); focusField("otp"); return; }
      go(3); return;
    }
    const nameError = validateName(name);
    if (nameError) { setErrors({ display_name: nameError }); focusField("display_name"); return; }
    if (Object.keys(identityErrors).length) { go(1, identityErrors); return; }
    const otpError = validateOtp(otp);
    if (otpError) { go(2, { otp: otpError }); return; }
    busy.current = true; setPending(true);
    let succeeded = false;
    try {
      await authApi.register({ ...identity, otp, display_name: name.trim(), avatar_url: avatar });
      succeeded = true;
      setOtp("");
      router.replace("/chats");
    } catch (error) {
      if (error instanceof AuthError) {
        if (error.status === 401) go(2, { otp: "Incorrect verification code. Try again." });
        else if (error.status === 409) go(1, {}, "This identifier is already registered. Edit it or sign in.");
        else if (error.status === 422) {
          const fields = error.fields;
          const target: Step = fields.username || fields.phone_number ? 1 : fields.otp ? 2 : 3;
          go(target, fields, error.message);
        } else if (error.status === 429) { start(error.retryAfter); setNotice("Too many attempts. Wait before trying again."); }
        else setNotice(error.message);
      } else setNotice("Account creation failed. Please retry.");
    } finally { if (!succeeded) { busy.current = false; setPending(false); } }
  }
  const { identity } = validateIdentity(mode, username, phone, both);

  return (
    <AuthFrame>
      <div className="registration-top">
        {step === 1 ? <Link className="back-link" href="/login"><ArrowLeft size={18} aria-hidden="true" /> Back to sign in</Link>
          : <button type="button" className="back-link" disabled={pending} onClick={() => go((step - 1) as Step)}><ArrowLeft size={18} aria-hidden="true" /> Back</button>}
        <span className="step-number">Step {step} of 3</span>
      </div>
      <ol className="stepper" aria-label="Registration progress">
        {STEPS.map((title, i) => <li key={title} aria-current={i + 1 === step ? "step" : undefined} className={i + 1 <= step ? "reached" : ""}><span>{i + 1 < step ? <Check size={14} aria-hidden="true" /> : i + 1}</span>{title}</li>)}
      </ol>
      <div className="intro"><h1 id="registration-title" tabIndex={-1}>{step === 1 ? "Create your account" : step === 2 ? "Enter your verification code" : "Set up your profile"}</h1>
        <p>{step === 1 ? "Enter your mobile number with its country code, or choose a username instead." : step === 2 ? "Confirm your identifier and enter the six-digit fixed verification code." : "Choose how friends will see you. Add your name and pick a profile picture."}</p></div>
      <form className="auth-form" onSubmit={submit} method="post" noValidate>
        {!ready && <p role="status" className="field-hint">Getting the form ready…</p>}
        <fieldset className="auth-controls" disabled={!ready || pending}>
        {step === 1 && <>
          <ModeSelector mode={mode} setMode={(value) => { setMode(value); setErrors({}); setNotice(""); }} />
          <IdentifierFields mode={mode} username={username} phone={phone} setUsername={setUsername} setPhone={setPhone} errors={errors} both={both} />
          <label className="checkbox-row"><input type="checkbox" checked={both} onChange={(e) => { setBoth(e.target.checked); setErrors({}); setNotice(""); }} />
            Also add {mode === "username" ? "a phone number" : "a username"} (optional)</label>
          <p className="field-hint">Please review our <Link href="/help">help and privacy information</Link> before continuing.</p>
        </>}
        {step === 2 && <>
          <div className="identifier-summary"><span>{identity.phone_number ?? identity.username}</span><button type="button" onClick={() => go(1)}>Edit</button></div>
          <CodeField otp={otp} setOtp={setOtp} error={errors.otp} />

        </>}
        {step === 3 && <>
          <div className="profile-preview"><Avatar name={name || "New user"} path={avatar} size={64} /><div><strong>{name.trim() || "Your display name"}</strong><p className="muted">Your profile preview</p></div></div>
          <Field id="display_name" label="Display name" error={errors.display_name}>
            <input id="display_name" name="display_name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100}
              placeholder="Your display name" aria-invalid={!!errors.display_name} aria-describedby={errors.display_name ? "display_name-error" : undefined} />
          </Field>
          <fieldset className="avatar-fieldset"><legend>Choose an avatar (optional)</legend>
            <div className="avatar-grid">
              {[null, ...AVATARS].map((path, i) => <label key={path ?? "initials"} className={avatar === path ? "avatar-option chosen" : "avatar-option"}>
                <input type="radio" name="avatar" checked={avatar === path} onChange={() => setAvatar(path)} aria-label={i === 0 ? "Use initials" : `Avatar ${i}`} />
                <Avatar name={name || "Your name"} path={path} size={38} /><span>{i === 0 ? "Initials" : `Avatar ${i}`}</span>
              </label>)}
            </div>{errors.avatar_url && <p role="alert" className="field-error">{errors.avatar_url}</p>}
          </fieldset>
        </>}
        {notice && <ErrorNotice>{notice}</ErrorNotice>}
        <button type="submit" className="primary-button" disabled={!ready || pending || seconds > 0}>
          {pending ? "Creating account…" : seconds ? `Retry in ${seconds}s` : step === 3 ? "Create account" : "Continue"}
          <ArrowRight size={18} aria-hidden="true" />
        </button>
        {pending && <p role="status" className="sr-only">Creating account</p>}
        </fieldset>
      </form>
      <p className="switch-link">Already registered? <Link href="/login">Sign in</Link></p>
    </AuthFrame>
  );
}
