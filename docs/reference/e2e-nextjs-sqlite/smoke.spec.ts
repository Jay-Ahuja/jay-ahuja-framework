import { test, expect, seed } from "./fixtures";

test("home page loads with one h1", { tag: "@live" }, async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Shelf");
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Shelf");
});

test("reads live data, not a build-time snapshot", async ({ page, db }) => {
  await page.goto("/");
  await expect(page.getByText("No books yet")).toBeVisible();
  seed(db);
  await page.reload();
  await expect(page.getByTestId("book-count")).toHaveText("4 books");
});
