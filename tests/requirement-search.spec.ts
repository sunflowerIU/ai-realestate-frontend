import { expect, test } from "@playwright/test";

test("requirement filters send matching budget and local land bounds", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "ma_access", value: "test-only-cookie", url: new URL(baseURL!).origin, httpOnly: true, sameSite: "Strict" }]);
  await page.route("**/api/session/me", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ user: { id: "agent-test", name: "Test Agent", email: "agent@example.com", role: "AGENT", status: "ACTIVE" } }) }));
  await page.route("**/api/data/**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } }) }));

  await page.goto("/workspace/requirements");
  await page.getByLabel("Search by").selectOption("client");
  await page.getByRole("textbox", { name: "Search Buyer requirements" }).fill("Mina");
  await page.getByPlaceholder("District, city, or locality").fill("Kathmandu");
  await page.getByLabel("Property type").selectOption("LAND");
  await page.getByLabel("Buyer wants to").selectOption("BUY");
  await page.getByLabel("Minimum matching budget").fill("25000");
  await page.getByLabel("Maximum matching budget").fill("60000");
  await expect(page.getByLabel("Budget unit")).toHaveValue("NPR");
  await page.getByLabel("Minimum land size").fill("1");
  const filteredRequest = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return url.pathname === "/api/data/requirements" && url.searchParams.get("location") === "Kathmandu" && url.searchParams.get("maxLandAreaSqMm") === "677263162";
  });
  await page.getByLabel("Maximum land size").fill("2");

  const params = new URL((await filteredRequest).url()).searchParams;
  expect(params.get("search")).toBe("Mina");
  expect(params.get("searchBy")).toBe("client");
  expect(params.get("propertyType")).toBe("LAND");
  expect(params.get("transactionType")).toBe("BUY");
  expect(params.get("budgetAtLeastNpr")).toBe("25000");
  expect(params.get("budgetAtMostNpr")).toBe("60000");
  expect(params.get("minLandAreaSqMm")).toBe("338631580");

  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByPlaceholder("District, city, or locality")).toHaveValue("");
  await expect(page.getByLabel("Property type")).toHaveValue("");
  await expect(page.getByLabel("Buyer wants to")).toHaveValue("");
});
