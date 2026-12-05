import {
  confirmWebsiteLogo,
  getWebsiteLogoUploadAuth,
} from "@/lib/api/client";

export async function uploadWebsiteLogo(file: File) {
  const auth = await getWebsiteLogoUploadAuth();
  const form = new FormData();
  form.set("file", file);
  form.set("fileName", file.name);
  form.set("publicKey", auth.publicKey);
  form.set("token", auth.token);
  form.set("expire", String(auth.expire));
  form.set("signature", auth.signature);
  form.set("folder", auth.folder);
  form.set("useUniqueFileName", String(auth.useUniqueFileName));

  let response: Response;
  try {
    response = await fetch(auth.uploadUrl, { method: "POST", body: form });
  } catch {
    throw new Error("Could not connect to ImageKit. Try uploading again.");
  }
  if (!response.ok) throw new Error(`ImageKit rejected the logo (${response.status}).`);
  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new Error("ImageKit returned an invalid response.");
  }
  if (!result || typeof result !== "object" || !("fileId" in result) || typeof result.fileId !== "string") {
    throw new Error("ImageKit did not return a file ID.");
  }
  return confirmWebsiteLogo(result.fileId);
}
