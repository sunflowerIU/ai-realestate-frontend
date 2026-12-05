import {
  confirmPropertyImage,
  getPropertyImageUploadAuth,
  replacePropertyCover,
  type PropertyImage,
} from "@/lib/api/client";

export type PropertyImageDraft = { cover: File | null; gallery: File[] };

async function compressPhoto(file: File) {
  const { default: imageCompression } = await import("browser-image-compression");
  const webp = document.createElement("canvas").toDataURL("image/webp").startsWith("data:image/webp");
  const compressed = await imageCompression(file, {
    maxSizeMB: 1.5,
    maxWidthOrHeight: 1920,
    initialQuality: 0.85,
    useWebWorker: false,
    ...(webp ? { fileType: "image/webp" } : {}),
  });
  const extension = compressed.type === "image/webp" ? "webp" : compressed.type === "image/png" ? "png" : "jpg";
  const base = file.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 80) || "property-photo";
  return new File([compressed], `${base}.${extension}`, { type: compressed.type || file.type });
}

async function uploadOne(propertyId: string, file: File, replaceCover = false): Promise<PropertyImage> {
  const image = await compressPhoto(file);
  const auth = await getPropertyImageUploadAuth(propertyId);
  const form = new FormData();
  form.set("file", image);
  form.set("fileName", image.name);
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
  if (!response.ok) throw new Error(`ImageKit rejected the image (${response.status}).`);
  const result: unknown = await response.json();
  if (!result || typeof result !== "object" || !("fileId" in result) || typeof result.fileId !== "string")
    throw new Error("ImageKit did not return a file ID.");
  return replaceCover ? replacePropertyCover(propertyId, result.fileId) : confirmPropertyImage(propertyId, result.fileId);
}

export async function uploadPropertyImages(propertyId: string, draft: PropertyImageDraft, hasCover = false) {
  const files = [...(draft.cover ? [draft.cover] : []), ...draft.gallery];
  const uploaded: PropertyImage[] = [];
  for (const [index, file] of files.entries()) {
    try {
      uploaded.push(await uploadOne(propertyId, file, index === 0 && Boolean(draft.cover) && hasCover));
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Upload failed.";
      throw new Error(`${uploaded.length} of ${files.length} photos uploaded. Photo ${index + 1} failed: ${reason}`);
    }
  }
  return uploaded;
}
