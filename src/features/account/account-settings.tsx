"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { getApiErrorMessage } from "@/lib/api/error-message";
import { changePasswordSchema } from "./schema";

type PasswordField = "currentPassword" | "newPassword" | "confirmPassword";
type FieldErrors = Partial<Record<PasswordField, string>>;

export function AccountSettings() {
  const router = useRouter();
  const [values, setValues] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [requestError, setRequestError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function change(field: PasswordField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setRequestError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const parsed = changePasswordSchema.safeParse(values);
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as PasswordField;
        if (!next[field]) next[field] = issue.message;
      }
      setErrors(next);
      return;
    }

    setSubmitting(true);
    setRequestError("");
    try {
      const response = await fetch("/api/session/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: parsed.data.currentPassword,
          newPassword: parsed.data.newPassword,
        }),
      });
      if (!response.ok) {
        const body: unknown = await response.json();
        setRequestError(getApiErrorMessage(body, "Could not change your password."));
        return;
      }
      setValues({ currentPassword: "", newPassword: "", confirmPassword: "" });
      toast.success("Password changed. Please sign in again.");
      router.replace("/login");
      router.refresh();
    } catch {
      setRequestError("Could not connect to the service. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="account-page">
      <div className="app-page-heading">
        <div>
          <span className="app-eyebrow">MY WORKSPACE / ACCOUNT</span>
          <h1>Account <em>&amp; security</em></h1>
          <p>Manage how you sign in to your CRM.</p>
        </div>
      </div>
      <section className="account-panel" aria-labelledby="change-password-heading">
        <div className="account-panel-heading">
          <span className="account-panel-icon"><KeyRound size={21} /></span>
          <div>
            <h2 id="change-password-heading">Change password</h2>
            <p>Enter your current password before choosing a new one.</p>
          </div>
        </div>
        <form onSubmit={(event) => void submit(event)} noValidate>
          <div className="account-fields">
            {([
              ["currentPassword", "Current password", "current-password"],
              ["newPassword", "New password", "new-password"],
              ["confirmPassword", "Confirm new password", "new-password"],
            ] as const).map(([field, label, autocomplete]) => (
              <div className="account-field" key={field}>
                <label htmlFor={field}>{label}</label>
                <Input
                  id={field}
                  type="password"
                  autoComplete={autocomplete}
                  value={values[field]}
                  onChange={(event) => change(field, event.target.value)}
                  aria-invalid={Boolean(errors[field])}
                  aria-describedby={errors[field] ? `${field}-error` : undefined}
                  disabled={submitting}
                />
                {errors[field] && <p className="account-field-error" id={`${field}-error`}>{errors[field]}</p>}
              </div>
            ))}
          </div>
          <p className="account-help">Use 8 to 128 characters for your new password.</p>
          {requestError && <p className="account-error" role="alert">{requestError}</p>}
          <div className="account-actions">
            <Button type="submit" disabled={submitting}>
              {submitting ? "Changing password…" : "Change password"}
            </Button>
          </div>
        </form>
      </section>
      <p className="account-session-note"><ShieldCheck size={17} /> After the change, all sessions end and you will need to sign in again.</p>
    </div>
  );
}
