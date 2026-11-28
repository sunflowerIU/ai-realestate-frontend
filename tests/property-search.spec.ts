import { expect, test } from "@playwright/test";

test("property filters use local units and clear cleanly", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "ma_access", value: "test-only-cookie", url: new URL(baseURL!).origin, httpOnly: true, sameSite: "Strict" }]);
  await page.route("**/api/session/me", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ user: { id: "agent-test", name: "Test Agent", email: "agent@example.com", role: "AGENT", status: "ACTIVE" } }) }));
  await page.route("**/api/data/**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } }) }));

  await page.goto("/workspace/properties");
  await page.getByPlaceholder("District, city, or locality").fill("Lalitpur");
  await page.getByLabel("Property type").selectOption("LAND");
  await page.getByLabel("Minimum price").fill("0.5");
  await page.getByLabel("Maximum price").fill("1");
  await page.getByLabel("Price unit").selectOption("CRORE");
  await page.getByLabel("Minimum land size").fill("2");
  const filteredRequest = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return url.pathname === "/api/data/properties" && url.searchParams.get("location") === "Lalitpur" && url.searchParams.get("minLandAreaSqM") === "33.863158" && url.searchParams.get("maxLandAreaSqM") === "67.726317";
  });
  await page.getByLabel("Maximum land size").fill("4");
  await page.getByLabel("Land unit").selectOption("DHUR");

  const filtered = await filteredRequest;
  const params = new URL(filtered.url()).searchParams;
  expect(params.get("propertyType")).toBe("LAND");
  expect(params.get("minPriceNpr")).toBe("5000000");
  expect(params.get("maxPriceNpr")).toBe("10000000");
  expect(params.get("maxLandAreaSqM")).toBe("67.726317");

  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByPlaceholder("District, city, or locality")).toHaveValue("");
  await expect(page.getByLabel("Property type")).toHaveValue("");
});
