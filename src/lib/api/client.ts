export type Pagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};
export type PageResult<T> = { items: T[]; pagination: Pagination };
export type Inquiry = { id: string; name: string; message: string; email: string | null; phone: string | null; viewedAt: string | null; createdAt: string };
export type InquiryPage = PageResult<Inquiry> & { unreadCount: number };
export type RecordRow = {
  id: string;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
};

import { getApiErrorMessage } from "./error-message";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

let refreshInFlight: Promise<boolean> | null = null;

async function refreshOnce() {
  if (!refreshInFlight)
    refreshInFlight = fetch("/api/session/refresh", { method: "POST" })
      .then((response) => response.ok)
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  return refreshInFlight;
}

async function request<T>(
  url: string,
  init?: RequestInit,
  retry = true,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, cache: "no-store" });
  } catch {
    throw new ApiError("Could not connect to the service.", 0);
  }
  if (response.status === 401 && retry) {
    if (await refreshOnce()) return request<T>(url, init, false);
    window.dispatchEvent(new Event("mero-session-expired"));
    throw new ApiError("Your session has expired.", 401);
  }
  if (!response.ok) {
    let message = "Something went wrong. Please try again.";
    try {
      const body: unknown = await response.json();
      message = getApiErrorMessage(body, message);
    } catch {
      /* Keep fallback. */
    }
    throw new ApiError(message, response.status);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export function listRecords<T extends RecordRow>(
  resource: string,
  params: Record<string, string | number | undefined> = {},
) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params))
    if (value !== undefined && value !== "") query.set(key, String(value));
  return request<PageResult<T>>(`/api/data/${resource}?${query}`);
}

export function listInquiries(page: number, viewed: "all" | "unread" | "viewed") {
  return request<InquiryPage>(`/api/data/inquiries?page=${page}&viewed=${viewed}`);
}

export function markInquiryViewed(id: string) {
  return request<Inquiry>(`/api/data/inquiries/${id}/viewed`, { method: "PATCH" });
}

export function getRecord<T extends RecordRow>(resource: string, id: string) {
  return request<T>(`/api/data/${resource}/${id}`);
}
export function getNextReferenceCode(resource: "clients" | "properties") {
  return request<{ code: string }>(`/api/data/${resource}/next-code`);
}
export function writeRecord<T>(
  resource: string,
  method: "POST" | "PATCH",
  payload: unknown,
  id?: string,
) {
  return request<T>(`/api/data/${resource}${id ? `/${id}` : ""}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}
export function actionRecord(
  resource: string,
  id: string,
  action: string,
  method: "POST" | "DELETE" = "POST",
) {
  return request<unknown>(
    `/api/data/${resource}/${id}${action ? `/${action}` : ""}`,
    { method },
  );
}

export type PropertyImage = {
  id: string;
  fileName: string;
  url: string;
  position: number;
  isCover: boolean;
};

export type PropertyImageUploadAuth = {
  uploadUrl: string;
  publicKey: string;
  token: string;
  expire: number;
  signature: string;
  folder: string;
  useUniqueFileName: boolean;
};

export function getPropertyImages(propertyId: string) {
  return request<PropertyImage[]>(`/api/data/properties/${propertyId}/images`);
}

export function getPropertyImageUploadAuth(propertyId: string) {
  return request<PropertyImageUploadAuth>(`/api/data/properties/${propertyId}/images/upload-auth`, {
    method: "POST",
  });
}

export function confirmPropertyImage(propertyId: string, fileId: string) {
  return request<PropertyImage>(`/api/data/properties/${propertyId}/images`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileId }),
  });
}

export function replacePropertyCover(propertyId: string, fileId: string) {
  return request<PropertyImage>(`/api/data/properties/${propertyId}/images/cover`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileId }),
  });
}

export function getWebsiteLogoUploadAuth() {
  return request<PropertyImageUploadAuth>("/api/data/tenant-website/logo/upload-auth", {
    method: "POST",
  });
}

export function confirmWebsiteLogo(fileId: string) {
  return request<{ logoUrl: string }>("/api/data/tenant-website/logo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileId }),
  });
}

export type TenantWebsite = {
  id: string;
  domain: string | null;
  subdomain: string | null;
  domainVerifiedAt: string | null;
  domainVerificationRecord: { name: string; type: "TXT"; value: string } | null;
  isEnabled: boolean;
  siteName: string | null;
  logoUrl: string | null;
  primaryColor: string | null;
  facebookUrl: string | null;
  tiktokUrl: string | null;
  instagramUrl: string | null;
  youtubeUrl: string | null;
  xUrl: string | null;
  whatsappUrl: string | null;
  footerText: string | null;
  phoneNumbers: string[];
};

export type TenantWebsitePayload = {
  domain: string | null;
  subdomain: string | null;
  isEnabled: boolean;
  siteName: string | null;
  logoUrl: string | null;
  primaryColor: string | null;
  facebookUrl: string | null;
  tiktokUrl: string | null;
  instagramUrl: string | null;
  youtubeUrl: string | null;
  xUrl: string | null;
  whatsappUrl: string | null;
  footerText: string | null;
  phoneNumbers: string[];
};

export async function getTenantWebsite(): Promise<TenantWebsite | null> {
  try {
    return await request<TenantWebsite>("/api/data/tenant-website");
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export function saveTenantWebsite(payload: TenantWebsitePayload, exists: boolean) {
  return request<TenantWebsite>("/api/data/tenant-website", {
    method: exists ? "PATCH" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function verifyTenantWebsiteDomain() {
  return request<TenantWebsite>("/api/data/tenant-website/verify-domain", {
    method: "POST",
  });
}

export function deleteTenantWebsite() {
  return request<void>("/api/data/tenant-website", { method: "DELETE" });
}
