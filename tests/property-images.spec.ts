import { expect, test } from "@playwright/test";

const propertyId = "00000000-0000-4000-8000-000000000061";
const property = {
  id: propertyId,
  title: "Garden home",
  propertyType: "HOUSE",
  transactionType: "SALE",
  status: "ACTIVE",
  publishStatus: "UNPUBLISHED",
  clientName: "Owner",
  code: "p61",
};

async function session(page: import("@playwright/test").Page, context: import("@playwright/test").BrowserContext, baseURL: string) {
  await context.addCookies([{ name: "ma_access", value: "test-only-cookie", url: new URL(baseURL).origin, httpOnly: true, sameSite: "Strict" }]);
  await page.route("**/api/session/me", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ user: { id: "agent-test", name: "Test Agent", email: "agent@example.com", role: "AGENT", status: "ACTIVE" } }) }));
}

test("property detail shows a lazy image carousel and separates the cover in edit", async ({ page, context, baseURL }) => {
  await session(page, context, baseURL!);
  const transformedRequests: string[] = [];
  let releasePreviews: () => void = () => {};
  const previewGate = new Promise<void>((resolve) => { releasePreviews = resolve; });
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9WlZ3QAAAABJRU5ErkJggg==", "base64");
  await page.route("https://ik.imagekit.io/demo/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.has("tr")) {
      transformedRequests.push(url.toString());
      await previewGate;
      return route.fulfill({ status: 400, contentType: "text/plain", body: "Transformation unavailable" });
    }
    return route.fulfill({ status: 200, contentType: "image/png", body: png });
  });
  const images = [
    { id: "image-1", fileName: "cover.webp", url: "https://ik.imagekit.io/demo/cover.webp", position: 1, isCover: true },
    { id: "image-2", fileName: "side.webp", url: "https://ik.imagekit.io/demo/side.webp", position: 2, isCover: false },
  ];
  await page.route("**/api/data/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const body = path.endsWith("/images") ? images : property;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  await page.goto(`/workspace/properties/${propertyId}`);
  const gallery = page.getByRole("region", { name: "Property photo gallery" });
  await expect(gallery.getByRole("img", { name: "Cover photo of the property" })).toBeVisible();
  await expect(gallery.getByRole("img", { name: "Cover photo of the property" })).toHaveAttribute("loading", "lazy");
  await gallery.getByRole("button", { name: "Next photo" }).click();
  await expect(gallery.getByRole("img", { name: "Property photo 2 of the property" })).toBeVisible();
  await page.getByRole("button", { name: "Edit property" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("img", { name: "Current property cover" })).toHaveCount(0);
  await expect(dialog.getByRole("img", { name: "side.webp" })).toHaveCount(0);
  expect(transformedRequests).toHaveLength(0);
  await dialog.getByRole("button", { name: "Show images" }).click();
  await expect.poll(() => transformedRequests.length).toBe(2);
  await expect(dialog.getByRole("status", { name: "Loading Current property cover" })).toBeVisible();
  await expect(dialog.getByRole("status", { name: "Loading side.webp" })).toBeVisible();
  expect(transformedRequests.every((url) => new URL(url).searchParams.get("tr") === "w-240,q-10,f-webp")).toBe(true);
  releasePreviews();
  await expect(dialog.getByRole("img", { name: "Current property cover" })).toHaveAttribute("src", "https://ik.imagekit.io/demo/cover.webp");
  await expect(dialog.getByRole("img", { name: "side.webp" })).toHaveAttribute("src", "https://ik.imagekit.io/demo/side.webp");
  await expect.poll(() => dialog.getByRole("img", { name: "Current property cover" }).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(dialog.getByRole("status", { name: "Loading Current property cover" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Hide images" }).click();
  await expect(dialog.getByRole("img", { name: "Current property cover" })).toHaveCount(0);
  await expect(dialog.getByText("3 image slots remaining")).toBeVisible();
});

test("editing uploads a compressed cover before gallery photos", async ({ page, context, baseURL }) => {
  await session(page, context, baseURL!);
  const images: Array<{ id: string; fileName: string; url: string; position: number; isCover: boolean }> = [];
  const uploaded: string[] = [];
  await page.route("**/api/data/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path.endsWith("/images/upload-auth"))
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ uploadUrl: "https://upload.imagekit.io/api/v1/files/upload", publicKey: "public_test", token: "token", expire: 9999999999, signature: "signature", folder: "/properties/agent-test/p61", useUniqueFileName: true }) });
    if (path.endsWith("/images") && method === "POST") {
      const { fileId } = route.request().postDataJSON();
      const image = { id: `image-${images.length + 1}`, fileName: `${fileId}.webp`, url: `https://ik.imagekit.io/demo/${fileId}.webp`, position: images.length + 1, isCover: images.length === 0 };
      images.push(image);
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(image) });
    }
    if (path.endsWith("/images")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(images) });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(property) });
  });
  await page.route("https://upload.imagekit.io/api/v1/files/upload", (route) => {
    uploaded.push(route.request().postData() ?? "");
    return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ fileId: `file-${uploaded.length}` }) });
  });
  await page.goto(`/workspace/properties/${propertyId}`);
  await page.getByRole("button", { name: "Edit property" }).click();
  const dialog = page.getByRole("dialog");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9WlZ3QAAAABJRU5ErkJggg==", "base64");
  await dialog.locator('input[type="file"]').first().setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: png });
  await dialog.locator('input[type="file"]').last().setInputFiles({ name: "gallery.png", mimeType: "image/png", buffer: png });
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("region", { name: "Property photo gallery" }).getByRole("img", { name: "Cover photo of the property" })).toBeVisible();
  expect(images.map((image) => image.isCover)).toEqual([true, false]);
  expect(uploaded).toHaveLength(2);
  expect(uploaded[0]).toContain("image/webp");
});

test("editing replaces a cover even when all five photo slots are full", async ({ page, context, baseURL }) => {
  await session(page, context, baseURL!);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9WlZ3QAAAABJRU5ErkJggg==", "base64");
  const images = Array.from({ length: 5 }, (_, index) => ({
    id: `image-${index + 1}`, fileName: `photo-${index + 1}.webp`, url: `https://ik.imagekit.io/demo/photo-${index + 1}.webp`, position: index + 1, isCover: index === 0,
  }));
  let replaced = false;
  await page.route("https://ik.imagekit.io/demo/**", (route) => route.fulfill({ status: 200, contentType: "image/png", body: png }));
  await page.route("**/api/data/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/images/upload-auth")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ uploadUrl: "https://upload.imagekit.io/api/v1/files/upload", publicKey: "public_test", token: "token", expire: 9999999999, signature: "signature", folder: "/properties/agent-test/p61", useUniqueFileName: true }) });
    if (path.endsWith("/images/cover") && route.request().method() === "POST") {
      expect(route.request().postDataJSON()).toEqual({ fileId: "replacement-file" });
      images[0] = { ...images[0], fileName: "new-cover.webp", url: "https://ik.imagekit.io/demo/new-cover.webp" };
      replaced = true;
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(images[0]) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(path.endsWith("/images") ? images : property) });
  });
  await page.route("https://upload.imagekit.io/api/v1/files/upload", (route) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ fileId: "replacement-file" }) }));
  await page.goto(`/workspace/properties/${propertyId}`);
  await page.getByRole("button", { name: "Edit property" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("5/5")).toBeVisible();
  await expect(dialog.getByText("Change cover")).toBeVisible();
  await dialog.locator('input[type="file"]').first().setInputFiles({ name: "replacement.png", mimeType: "image/png", buffer: png });
  await dialog.getByRole("button", { name: "Show images" }).click();
  await expect(dialog.getByRole("img", { name: "Selected property cover" })).toBeVisible();
  await expect(dialog.getByText("5/5")).toBeVisible();
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect.poll(() => replaced).toBe(true);
  expect(images).toHaveLength(5);
});

test("creating a property uploads the chosen cover first and enforces five total photos", async ({ page, context, baseURL }) => {
  await session(page, context, baseURL!);
  const confirmed: string[] = [];
  let uploaded = 0;
  await page.route("**/api/data/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path.endsWith("/next-code")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ code: "p61" }) });
    if (path.endsWith("/images/upload-auth")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ uploadUrl: "https://upload.imagekit.io/api/v1/files/upload", publicKey: "public_test", token: "token", expire: 9999999999, signature: "signature", folder: "/properties/agent-test/p61", useUniqueFileName: true }) });
    if (path.endsWith("/images") && method === "POST") {
      const { fileId } = route.request().postDataJSON();
      confirmed.push(fileId);
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ id: `image-${confirmed.length}`, fileName: `${fileId}.webp`, url: `https://ik.imagekit.io/demo/${fileId}.webp`, position: confirmed.length, isCover: confirmed.length === 1 }) });
    }
    if (path.endsWith("/properties") && method === "POST") return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify(property) });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } }) });
  });
  await page.route("https://upload.imagekit.io/api/v1/files/upload", (route) => {
    uploaded += 1;
    return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ fileId: `file-${uploaded}` }) });
  });
  await page.goto("/workspace/properties");
  await page.getByRole("button", { name: "Add property" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Listing title").fill("Garden home");
  await dialog.getByLabel("Property type").selectOption("HOUSE");
  await dialog.getByLabel("For").selectOption("SALE");
  await dialog.getByLabel("Owner / seller name").fill("Owner");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9WlZ3QAAAABJRU5ErkJggg==", "base64");
  await dialog.locator('input[type="file"]').first().setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: png });
  await dialog.locator('input[type="file"]').last().setInputFiles(Array.from({ length: 5 }, (_, index) => ({ name: `extra-${index}.png`, mimeType: "image/png", buffer: png })));
  await expect(dialog.getByText("4 image slots remaining")).toBeVisible();
  await dialog.locator('input[type="file"]').last().setInputFiles(Array.from({ length: 4 }, (_, index) => ({ name: `gallery-${index}.png`, mimeType: "image/png", buffer: png })));
  await expect(dialog.getByText("0 image slots remaining")).toBeVisible();
  await dialog.getByRole("button", { name: "Add property" }).click();
  await expect(dialog).toHaveCount(0);
  expect(confirmed).toEqual(["file-1", "file-2", "file-3", "file-4", "file-5"]);
});
