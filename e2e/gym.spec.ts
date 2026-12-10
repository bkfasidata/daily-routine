import { expect, test, type Page } from "@playwright/test";

async function startLocal(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: /Dùng trên thiết bị này/ }).click();
  await expect(page).toHaveURL(/\/$/);
}

async function totalXp(page: Page) {
  await page.goto("/");
  const card = page.locator("section", { has: page.getByRole("heading", { name: "Tổng XP" }) });
  return Number((await card.locator("p.text-4xl").innerText()).replace(/\D/g, ""));
}

async function logSets(page: Page, kg?: string) {
  const block = page.getByTestId("exercise-block").first();
  await expect(block.getByLabel("kg 1")).toHaveValue(/\d/);
  if (kg) {
    await block.getByLabel("kg 1").fill(kg);
    await block.getByLabel("kg 1").blur();
  }
  await block.getByRole("button", { name: "Đánh dấu set 1 xong" }).click();
  await expect(page.getByRole("timer")).toBeVisible(); // rest countdown starts
  await page.getByRole("button", { name: "Bỏ qua" }).click();
  await expect(page.getByRole("timer")).toBeHidden();
  await expect(block.getByRole("button", { name: "Đánh dấu set 1 xong" })).toHaveAttribute("aria-pressed", "true");
}

test("gym: plan → workout → rest timer → finish → PR, XP counted once", async ({ page }) => {
  await startLocal(page);
  await page.goto("/gym/plans");
  await page.getByRole("button", { name: "Giáo án mới" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tên giáo án").fill("Push");
  for (const b of await dialog.getByRole("group", { name: "Ngày tập trong tuần" }).getByRole("button").all()) await b.click(); // every day
  await dialog.getByRole("button", { name: "Thêm bài tập" }).click();
  const picker = page.getByRole("dialog", { name: "Thêm bài tập" });
  await picker.getByLabel("Tìm bài tập").fill("day nguc thanh");
  await picker.getByRole("button", { name: /Đẩy ngực thanh đòn/ }).click();
  const item = dialog.getByTestId("plan-item");
  await item.getByLabel("Số set").fill("2");
  await item.getByLabel("Số rep").fill("8");
  await item.getByLabel("kg").fill("60");
  await dialog.getByRole("button", { name: "Lưu" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("plan-card").filter({ hasText: "Push" })).toContainText("2×8 @60kg");

  // today's plan → start
  await page.goto("/gym");
  await page.getByRole("button", { name: "Bắt đầu tập" }).first().click();
  await expect(page).toHaveURL(/\/gym\/workout\?id=/);
  await expect(page.getByTestId("exercise-block")).toHaveCount(1);
  await expect(page.getByLabel("Rep 2")).toHaveValue("8");
  await logSets(page);
  await page.getByRole("button", { name: "Hoàn thành" }).click();
  await expect(page).toHaveURL(/\/gym$/);
  await expect(page.getByTestId("recent-workout")).toHaveCount(1);
  expect(await totalXp(page)).toBe(40);

  await page.goto("/gym/exercises/detail?id=bench-press");
  await expect(page.getByTestId("pr-max_weight")).toContainText("60");

  // second session: heavier = new records
  await page.goto("/gym");
  await page.getByRole("button", { name: "Bắt đầu tập" }).first().click();
  await expect(page).toHaveURL(/\/gym\/workout\?id=/);
  const url = page.url();
  await logSets(page, "70");
  await page.getByRole("button", { name: "Hoàn thành" }).click();
  await expect(page.getByText(/Kỷ lục mới/).first()).toBeVisible();
  await expect(page).toHaveURL(/\/gym$/);
  expect(await totalXp(page)).toBe(125); // 40 + 40 + 3 records (weight, 1RM, session volume) × 15
  await page.goto("/gym/exercises/detail?id=bench-press");
  await expect(page.getByTestId("pr-max_weight")).toContainText("70");

  // deleting that workout takes its XP back and restores the old record
  await page.goto(url);
  await page.getByRole("button", { name: /Xóa buổi tập/ }).click();
  await page.getByRole("button", { name: /Bấm lần nữa để xóa/ }).click();
  await expect(page).toHaveURL(/\/gym$/);
  expect(await totalXp(page)).toBe(40);
  await page.goto("/gym/exercises/detail?id=bench-press");
  await expect(page.getByTestId("pr-max_weight")).toContainText("60");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("gym: custom exercise in the library", async ({ page }) => {
  await startLocal(page);
  await page.goto("/gym/exercises");
  await page.getByLabel("Nhóm cơ chính").selectOption("glutes");
  await expect(page.getByTestId("exercise-card").filter({ hasText: "Đẩy hông" })).toBeVisible();
  await page.getByRole("button", { name: "Bài tập mới" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tên bài tập").fill("Bulgarian split squat");
  await dialog.getByLabel("Nhóm cơ chính").selectOption("quads");
  await dialog.getByRole("button", { name: "Mông" }).click();
  await dialog.getByLabel(/Hướng dẫn/).fill("Chân sau gác ghế\nHạ gối sau xuống");
  await dialog.getByRole("button", { name: "Lưu" }).click();
  await expect(page.getByRole("heading", { name: "Bulgarian split squat" })).toBeVisible();
  await expect(page.getByText("Chân sau gác ghế")).toBeVisible();
  await page.goto("/gym/exercises");
  await page.getByLabel("Tìm bài tập").fill("bulgarian");
  await expect(page.getByTestId("exercise-card")).toHaveCount(1);
  await expect(page.getByTestId("exercise-card")).toContainText("Tự tạo");
});
