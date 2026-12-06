"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  CircleAlert,
  Copy,
  Globe2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DeleteDialog } from "@/components/ui/delete-dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import {
  deleteTenantWebsite,
  getTenantWebsite,
  saveTenantWebsite,
  verifyTenantWebsiteDomain,
  type TenantWebsite,
  type TenantWebsitePayload,
} from "@/lib/api/client";
import { LoadingIndicator } from "@/features/app/loading-indicator";
import { uploadWebsiteLogo } from "./logo-upload";

type FormValues = {
  siteName: string;
  subdomain: string;
  domain: string;
  logoUrl: string;
  primaryColor: string;
  isEnabled: boolean;
  facebookUrl: string;
  tiktokUrl: string;
  instagramUrl: string;
  youtubeUrl: string;
  xUrl: string;
  whatsappUrl: string;
  footerText: string;
  phoneNumbers: string[];
};

const socialFields = [
  { key: "facebookUrl", label: "Facebook", placeholder: "https://facebook.com/yourpage" },
  { key: "tiktokUrl", label: "TikTok", placeholder: "https://tiktok.com/@youraccount" },
  { key: "instagramUrl", label: "Instagram", placeholder: "https://instagram.com/youraccount" },
  { key: "youtubeUrl", label: "YouTube", placeholder: "https://youtube.com/@yourchannel" },
  { key: "xUrl", label: "X", placeholder: "https://x.com/youraccount" },
  { key: "whatsappUrl", label: "WhatsApp", placeholder: "https://wa.me/9779800000000" },
] as const;

function normalizeDomain(value: string): string {
  return value.trim().toLowerCase().replace(/^www\./, "");
}

function valuesFrom(website: TenantWebsite | null): FormValues {
  return {
    siteName: website?.siteName ?? "",
    subdomain: website?.subdomain ?? "",
    domain: website?.domain ?? "",
    logoUrl: website?.logoUrl ?? "",
    primaryColor: website?.primaryColor ?? "",
    isEnabled: website?.isEnabled ?? true,
    facebookUrl: website?.facebookUrl ?? "",
    tiktokUrl: website?.tiktokUrl ?? "",
    instagramUrl: website?.instagramUrl ?? "",
    youtubeUrl: website?.youtubeUrl ?? "",
    xUrl: website?.xUrl ?? "",
    whatsappUrl: website?.whatsappUrl ?? "",
    footerText: website?.footerText ?? "",
    phoneNumbers: Array.from({ length: 3 }, (_, index) => website?.phoneNumbers?.[index] ?? ""),
  };
}

function toPayload(values: FormValues): TenantWebsitePayload {
  return {
    siteName: values.siteName.trim() || null,
    subdomain: values.subdomain.trim().toLowerCase() || null,
    domain: normalizeDomain(values.domain) || null,
    logoUrl: values.logoUrl.trim() || null,
    primaryColor: values.primaryColor.trim() || null,
    isEnabled: values.isEnabled,
    facebookUrl: values.facebookUrl.trim() || null,
    tiktokUrl: values.tiktokUrl.trim() || null,
    instagramUrl: values.instagramUrl.trim() || null,
    youtubeUrl: values.youtubeUrl.trim() || null,
    xUrl: values.xUrl.trim() || null,
    whatsappUrl: values.whatsappUrl.trim() || null,
    footerText: values.footerText.trim() || null,
    phoneNumbers: values.phoneNumbers.map((number) => number.trim()).filter(Boolean),
  };
}

const queryKey = ["tenant-website"] as const;

export function WebsiteSettings() {
  const query = useQuery({ queryKey, queryFn: getTenantWebsite, retry: false });

  if (query.isPending) {
    return (
      <div className="resource-state">
        <LoadingIndicator label="Loading website settings" />
      </div>
    );
  }
  if (query.error) {
    return (
      <div className="resource-state">
        <strong>Could not load your website.</strong>
        <p>{query.error.message}</p>
        <Button variant="outline" onClick={() => void query.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  return (
    <WebsiteEditor key={query.data?.id ?? "new"} website={query.data ?? null} />
  );
}

function WebsiteEditor({ website }: { website: TenantWebsite | null }) {
  const queryClient = useQueryClient();
  const [values, setValues] = useState<FormValues>(() => valuesFrom(website));
  const [error, setError] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const save = useMutation({
    mutationFn: (payload: TenantWebsitePayload) =>
      saveTenantWebsite(payload, Boolean(website)),
    onSuccess: (saved) => {
      queryClient.setQueryData(queryKey, saved);
      setValues(valuesFrom(saved));
      setError("");
      toast.success(
        website ? "Website settings saved." : "Website registered.",
      );
    },
    onError: (reason) => setError(reason.message),
  });
  const verify = useMutation({
    mutationFn: verifyTenantWebsiteDomain,
    onSuccess: (verified) => {
      queryClient.setQueryData(queryKey, verified);
      setError("");
      toast.success("Domain verified.");
    },
    onError: (reason) => setError(reason.message),
  });
  const logoUpload = useMutation({
    mutationFn: uploadWebsiteLogo,
    onSuccess: ({ logoUrl }) => {
      queryClient.setQueryData<TenantWebsite | null>(queryKey, (current) =>
        current ? { ...current, logoUrl } : current,
      );
      setValues((current) => ({ ...current, logoUrl }));
      setError("");
      toast.success("Website logo uploaded.");
    },
    onError: (reason) => setError(reason.message),
  });
  const remove = useMutation({
    mutationFn: deleteTenantWebsite,
    onSuccess: () => {
      queryClient.setQueryData(queryKey, null);
      setDeleteOpen(false);
      setError("");
      toast.success("Website deleted.");
    },
    onError: (reason) => {
      setDeleteOpen(false);
      setError(reason.message);
    },
  });

  function change<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const payload = toPayload(values);
    if (!payload.domain && !payload.subdomain) {
      setError(
        "Enter a subdomain or a custom domain to register your website.",
      );
      return;
    }
    save.mutate(payload);
  }

  function chooseLogo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Choose a JPEG, PNG, or WebP logo.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Choose a logo smaller than 10 MB.");
      return;
    }
    setError("");
    logoUpload.mutate(file);
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy. Select and copy the value instead.");
    }
  }

  const domainChanged =
    website && normalizeDomain(values.domain) !== normalizeDomain(website.domain ?? "");
  const pendingRecord = website?.domainVerificationRecord;
  const busy =
    save.isPending ||
    verify.isPending ||
    remove.isPending ||
    logoUpload.isPending;

  return (
    <div className="resource-page website-page">
      <div className="app-page-heading">
        <div>
          <div className="app-eyebrow">YOUR BUSINESS / PUBLIC PRESENCE</div>
          <h1>
            My website<span>.</span>
          </h1>
          <p>
            Register your website address, choose its name and appearance, and
            prove ownership of a custom domain.
          </p>
        </div>
        <div
          className="website-state"
          aria-label={
            website
              ? website.isEnabled
                ? "Website enabled"
                : "Website disabled"
              : "Website not registered"
          }
        >
          <Globe2 size={17} />{" "}
          {website
            ? website.isEnabled
              ? "Enabled"
              : "Disabled"
            : "Not registered"}
        </div>
      </div>

      <div className="website-layout">
        <form className="website-panel" onSubmit={submit}>
          <div className="website-panel-heading">
            <span>01 / WEBSITE DETAILS</span>
            <h2>{website ? "Edit your website" : "Register your website"}</h2>
            <p>Only your signed-in account can change these settings.</p>
          </div>
          <div className="website-form-grid">
            <div className="website-field">
              <label htmlFor="site-name">Site name</label>
              <Input
                id="site-name"
                value={values.siteName}
                onChange={(event) => change("siteName", event.target.value)}
                placeholder="KPS RealEstate"
                maxLength={120}
                disabled={busy}
              />
              <small>Displayed as your website name.</small>
            </div>
            <div className="website-field">
              <label htmlFor="subdomain">Subdomain label</label>
              <Input
                id="subdomain"
                value={values.subdomain}
                onChange={(event) => change("subdomain", event.target.value)}
                placeholder="kps"
                maxLength={63}
                autoCapitalize="none"
                spellCheck={false}
                disabled={busy}
              />
              <small>
                Use letters, numbers, or hyphens. Your hosting setup determines
                the full address.
              </small>
            </div>
            <div className="website-field website-wide">
              <label htmlFor="domain">Custom domain</label>
              <Input
                id="domain"
                value={values.domain}
                onChange={(event) => change("domain", event.target.value)}
                placeholder="kpsrealestate.com"
                maxLength={253}
                autoCapitalize="none"
                spellCheck={false}
                disabled={busy}
              />
              <small>
                Enter the hostname only, without https:// or a path. A leading www. is removed when you save.
              </small>
            </div>
            <div className="website-field website-wide">
              <label htmlFor="logo-url">Logo URL</label>
              <Input
                id="logo-url"
                type="url"
                value={values.logoUrl}
                onChange={(event) => change("logoUrl", event.target.value)}
                placeholder="https://example.com/logo.png"
                maxLength={2048}
                disabled={busy}
              />
              <small>
                Use a publicly accessible HTTPS image URL, or upload a logo
                below.
              </small>
              {values.logoUrl && (
                <div className="mt-3 flex min-h-20 items-center justify-center border border-[var(--app-border)] bg-[var(--app-soft)] p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- User-selected CDN URL needs a direct preview. */}
                  <img
                    src={values.logoUrl}
                    alt="Website logo preview"
                    className="max-h-20 max-w-full object-contain"
                  />
                </div>
              )}
              {website ? (
                <div className="mt-3">
                  <label
                    htmlFor="website-logo-file"
                    className="inline-flex cursor-pointer items-center gap-2 border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-xs font-bold text-[var(--app-ink)] hover:bg-[var(--app-soft)]"
                  >
                    <Upload size={15} />{" "}
                    {logoUpload.isPending ? "Uploading logo…" : "Upload logo"}
                  </label>
                  <input
                    id="website-logo-file"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={chooseLogo}
                    disabled={busy}
                  />
                  <small>
                    JPEG, PNG, or WebP, up to 10 MB. Uploading saves the logo
                    immediately.
                  </small>
                </div>
              ) : (
                <small>Register the website before uploading a logo.</small>
              )}
            </div>
            <div className="website-field">
              <label htmlFor="primary-color">Primary color</label>
              <div className="website-color-row">
                <Input
                  id="primary-color"
                  value={values.primaryColor}
                  onChange={(event) =>
                    change("primaryColor", event.target.value)
                  }
                  placeholder="#2859E6"
                  pattern="#[0-9a-fA-F]{6}"
                  maxLength={7}
                  disabled={busy}
                />
                <input
                  type="color"
                  className="website-color-picker"
                  aria-label="Choose primary color"
                  value={/^#[0-9a-fA-F]{6}$/.test(values.primaryColor) ? values.primaryColor : "#2859E6"}
                  onChange={(event) => change("primaryColor", event.target.value)}
                  disabled={busy}
                />
              </div>
              <small>Choose a color or enter its six-digit hex value. Leave the value empty to use the default.</small>
            </div>
            <label className="website-toggle">
              <input
                type="checkbox"
                checked={values.isEnabled}
                onChange={(event) => change("isEnabled", event.target.checked)}
                disabled={busy}
              />
              <span>
                <strong>Website enabled</strong>
                <small>
                  Turn this off to hide the public website and its property
                  feed.
                </small>
              </span>
            </label>
          </div>
          <div className="website-section-heading">
            <h3>Social media links</h3>
            <p>Optional. Add the full HTTPS URL for each account you want to show on your website.</p>
          </div>
          <div className="website-form-grid">
            {socialFields.map(({ key, label, placeholder }) => (
              <div className="website-field" key={key}>
                <label htmlFor={key}>{label}</label>
                <Input
                  id={key}
                  type="url"
                  value={values[key]}
                  onChange={(event) => change(key, event.target.value)}
                  placeholder={placeholder}
                  pattern="https://.*"
                  title="Enter a full HTTPS URL"
                  maxLength={2048}
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={busy}
                />
              </div>
            ))}
          </div>
          <div className="website-section-heading">
            <h3>Contact and footer</h3>
            <p>Add up to three phone numbers and optional text for your website footer.</p>
          </div>
          <div className="website-form-grid">
            {[0, 1, 2].map((index) => (
              <div className="website-field" key={index}>
                <label htmlFor={`phone-number-${index}`}>Phone number {index + 1}</label>
                <Input
                  id={`phone-number-${index}`}
                  type="tel"
                  value={values.phoneNumbers[index]}
                  onChange={(event) =>
                    change("phoneNumbers", values.phoneNumbers.map((number, position) =>
                      position === index ? event.target.value : number,
                    ))
                  }
                  placeholder="+977 9800000000"
                  maxLength={40}
                  disabled={busy}
                />
              </div>
            ))}
            <div className="website-field website-wide">
              <label htmlFor="footer-text">Footer text</label>
              <Textarea
                id="footer-text"
                value={values.footerText}
                onChange={(event) => change("footerText", event.target.value)}
                placeholder="Your trusted partner in real estate."
                maxLength={1000}
                rows={4}
                disabled={busy}
              />
              <small>Up to 1,000 characters.</small>
            </div>
          </div>
          {domainChanged && (
            <p className="website-note">
              <CircleAlert size={16} /> Saving a new domain clears its previous
              verification. Add the new DNS record before using it publicly.
            </p>
          )}
          {error && (
            <p className="website-error" role="alert">
              <CircleAlert size={16} />
              {error}
            </p>
          )}
          <div className="website-form-actions">
            <Button type="submit" disabled={busy}>
              {save.isPending
                ? "Saving…"
                : website
                  ? "Save changes"
                  : "Register website"}
            </Button>
            {website && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setValues(valuesFrom(website))}
                disabled={busy}
              >
                Discard changes
              </Button>
            )}
          </div>
        </form>

        <div className="website-side">
          <section className="website-panel website-verification">
            <div className="website-panel-heading">
              <span>02 / DOMAIN VERIFICATION</span>
              <h2>Prove domain ownership</h2>
            </div>
            {!website?.domain ? (
              <p className="website-empty-copy">
                Add a custom domain to receive a DNS verification record. A
                subdomain label does not need this step.
              </p>
            ) : website.domainVerifiedAt ? (
              <div className="website-verified">
                <ShieldCheck size={20} />
                <div>
                  <strong>Domain verified</strong>
                  <span>{website.domain}</span>
                </div>
              </div>
            ) : pendingRecord ? (
              <>
                <p className="website-help">
                  Add this TXT record at your DNS provider, wait for it to
                  appear, then select Verify domain.
                </p>
                <div className="website-dns-row">
                  <span>Type</span>
                  <code>{pendingRecord.type}</code>
                </div>
                <div className="website-dns-row">
                  <span>Name / host</span>
                  <code>{pendingRecord.name}</code>
                  <button
                    type="button"
                    onClick={() => void copy(pendingRecord.name)}
                    aria-label="Copy TXT name"
                  >
                    <Copy size={15} />
                  </button>
                </div>
                <div className="website-dns-row">
                  <span>Value</span>
                  <code>{pendingRecord.value}</code>
                  <button
                    type="button"
                    onClick={() => void copy(pendingRecord.value)}
                    aria-label="Copy TXT value"
                  >
                    <Copy size={15} />
                  </button>
                </div>
                {copied && (
                  <p className="website-copied" role="status">
                    <Check size={14} /> Copied
                  </p>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setError("");
                    verify.mutate();
                  }}
                  disabled={busy || Boolean(domainChanged)}
                >
                  <RefreshCw size={16} />{" "}
                  {verify.isPending ? "Checking DNS…" : "Verify domain"}
                </Button>
                {domainChanged && (
                  <small>Save the new domain before verifying it.</small>
                )}
              </>
            ) : (
              <p className="website-empty-copy">
                Save your custom domain to generate a verification record.
              </p>
            )}
          </section>
          <section className="website-panel website-next">
            <div className="website-panel-heading">
              <span>03 / GO LIVE</span>
              <h2>Make listings visible</h2>
            </div>
            <p>
              Publish individual properties from the Properties section. The
              public feed includes only published, non-archived properties.
            </p>
            <p>
              DNS verification proves ownership. To open your custom domain in a
              browser, also point it to your website host and configure HTTPS
              there.
            </p>
          </section>
          {website && (
            <div className="website-delete">
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                disabled={busy}
              >
                <Trash2 size={16} /> Delete website
              </button>
              <span>
                This removes the website settings and its domain association.
                Your property records remain.
              </span>
            </div>
          )}
        </div>
      </div>
      <DeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete your website?"
        description="The domain and website settings will be removed. Your property records will remain in your workspace."
        confirmationText="DELETE"
        confirmLabel="Delete website"
        pending={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </div>
  );
}
