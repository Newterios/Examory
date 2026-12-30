"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { AuthApiError } from "@/lib/auth/api";
import { useAuth } from "@/lib/auth/context";

export function LoginForm() {
  const router = useRouter();
  const { signIn } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<
    "email" | "password" | "credentials" | "form" | null
  >(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const emailRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter your university email address.");
      setErrorField("email");
      emailRef.current?.focus();
      return;
    }
    if (!password) {
      setError("Please enter your password.");
      setErrorField("password");
      passwordRef.current?.focus();
      return;
    }

    setError(null);
    setErrorField(null);
    setIsSubmitting(true);

    try {
      await signIn(trimmedEmail, password);
      setEmail("");
      setPassword("");
      setShowPassword(false);
      setError(null);
      setIsSubmitting(false);
      router.replace("/dashboard");
    } catch (err) {
      setPassword("");
      setShowPassword(false);
      if (err instanceof AuthApiError) {
        setError(err.message);
        setErrorField(
          err.status === 401 || err.code === "invalid_credentials"
            ? "credentials"
            : "form",
        );
      } else {
        setError(
          "Unable to reach the Examory authentication service. Check that the API gateway is running.",
        );
        setErrorField("form");
      }
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {error && (
        <div
          id="login-form-error"
          role="alert"
          aria-live="polite"
          className="flex items-start gap-2.5 rounded-[6px] border border-error-border bg-error-bg px-3 py-2.5 text-[13px] leading-5 text-error-text"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="space-y-1.5">
        <label
          htmlFor="email"
          className="block text-[13px] font-medium text-ink"
        >
          Email
        </label>
        <input
          ref={emailRef}
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          aria-invalid={errorField === "email" || errorField === "credentials"}
          aria-describedby={error ? "login-form-error" : undefined}
          disabled={isSubmitting}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="student@astanait.edu.kz"
          className="block h-[44px] w-full rounded-[6px] border border-border-control bg-surface px-3 text-[15px] text-ink placeholder:text-secondary disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="password"
          className="block text-[13px] font-medium text-ink"
        >
          Password
        </label>
        <div className="relative flex items-center">
          <input
            ref={passwordRef}
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            aria-invalid={errorField === "password" || errorField === "credentials"}
            aria-describedby={error ? "login-form-error" : undefined}
            disabled={isSubmitting}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            className="block h-[44px] w-full rounded-[6px] border border-border-control bg-surface pl-3 pr-12 text-[15px] text-ink placeholder:text-secondary disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            disabled={isSubmitting}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="absolute right-0 flex h-[44px] w-[44px] items-center justify-center rounded-[6px] text-secondary hover:text-ink disabled:cursor-not-allowed disabled:text-secondary"
          >
            {showPassword ? (
              <EyeOff className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden="true" />
            ) : (
              <Eye className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="mt-2 flex h-[44px] w-full items-center justify-center gap-2 rounded-[6px] bg-accent px-4 text-[15px] font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
      >
        {isSubmitting && (
          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
        )}
        <span>{isSubmitting ? "Signing in..." : "Sign in"}</span>
      </button>

      <p className="border-t border-border pt-4 text-[13px] leading-5 text-secondary">
        Accounts are provisioned by your university administrator. Self-registration is disabled.
      </p>
    </form>
  );
}
