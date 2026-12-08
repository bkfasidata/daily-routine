import { expect, test, type Page } from "@playwright/test";

async function startLocal(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: /Dùng trên thiết bị này/ }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

async function totalXp(page: Page) {
  const card = page.locator("section", { has: page.getByRole("heading", { name: "Tổng XP" }) });
  return Number((await card.locator("p.text-4xl").innerText()).replace(/\D/g, ""));
}

async function openQuick(page: Page, item: RegExp) {
  await page.getByRole("button", { name: "Thêm nhanh" }).locator("visible=true").first().click();
  await page.getByRole("menuitem", { name: item }).click();
}

test("local mode: create a task, complete it, XP is granted exactly once", async ({ page }) => {
  await startLocal(page);
  expect(await totalXp(page)).toBe(0);

  await openQuick(page, /^Công việc$/);
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tiêu đề").fill("Chuẩn bị báo cáo tuần");
  await dialog.getByLabel("Ưu tiên").selectOption("3");
  await dialog.getByRole("button", { name: "Lưu" }).click();
  await expect(dialog).toBeHidden();

  const todo = page.locator("section", { has: page.getByRole("heading", { name: "Cần làm" }) });
  await expect(todo.getByText("Chuẩn bị báo cáo tuần")).toBeVisible();
  const check = todo.getByRole("button", { name: "Đánh dấu xong" }).first();

  await check.click();
  await expect.poll(() => totalXp(page)).toBe(15);
  await check.click(); // undo
  await expect.poll(() => totalXp(page)).toBe(0);
  await check.click(); // done again: still only 15
  await expect.poll(() => totalXp(page)).toBe(15);

  // survives a reload (IndexedDB)
  await page.reload();
  await expect.poll(() => totalXp(page)).toBe(15);
  await expect(page.getByText("Chuẩn bị báo cáo tuần").first()).toBeVisible();
});

test("habit: create from a suggestion, check in, see streak and heatmap", async ({ page }) => {
  await startLocal(page);
  await openQuick(page, /^Thói quen$/);
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Lập kế hoạch ngày" }).click();
  await dialog.getByRole("button", { name: "Lưu" }).click();
  await expect(dialog).toBeHidden();

  const habits = page.locator("section", { has: page.getByRole("heading", { name: "Thói quen hôm nay" }) });
  await habits.getByRole("button", { name: "Lập kế hoạch ngày" }).click();
  await expect.poll(() => totalXp(page)).toBe(30); // 10 check-in + 20 all-habits bonus

  await page.goto("/habits");
  await expect(page.getByRole("heading", { name: "Lập kế hoạch ngày" })).toBeVisible();
  await expect(page.getByText("🔥 1")).toBeVisible();
  await page.getByRole("link", { name: /Lập kế hoạch ngày/ }).first().click();
  await expect(page.getByRole("img", { name: "Heatmap" })).toBeVisible();
});

test("scheduled task shows on the dashboard timeline and in the calendar", async ({ page }) => {
  await startLocal(page);
  await openQuick(page, /^Công việc$/);
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tiêu đề").fill("Tập gym");
  await dialog.getByRole("checkbox", { name: "Bắt đầu" }).check();
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  await dialog.locator('input[type="datetime-local"]').first().fill(`${day}T23:00`);
  await dialog.locator('input[type="datetime-local"]').nth(1).fill(`${day}T23:45`);
  await dialog.getByRole("button", { name: "Lưu" }).click();
  await expect(dialog).toBeHidden();
  const sched = page.locator("section", { has: page.getByRole("heading", { name: "Lịch hôm nay" }) });
  await expect(sched.getByText("Tập gym")).toBeVisible();
  await expect(sched.getByText("23:00–23:45")).toBeVisible();

  await page.goto("/calendar");
  await expect(page.locator(".fc")).toBeVisible();
  await expect(page.locator(".fc-event", { hasText: "Tập gym" }).first()).toBeVisible();
});

test("settings: switch to English and dark mode", async ({ page }) => {
  await startLocal(page);
  await page.goto("/settings");
  await page.getByLabel("Ngôn ngữ").selectOption("en");
  await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("quick note is saved and searchable", async ({ page }) => {
  await startLocal(page);
  await openQuick(page, /^Ghi chú$/);
  const dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder(/Markdown/).fill("# Ý tưởng\n- [ ] Học từ vựng Automation");
  await dialog.getByRole("button", { name: "Lưu" }).click();
  await expect(dialog).toBeHidden();
  await page.goto("/notes");
  await page.getByLabel("Tìm trong ghi chú").fill("automation");
  await expect(page.getByRole("heading", { name: "Ý tưởng", level: 3 })).toBeVisible();
  await page.getByLabel("Tìm trong ghi chú").fill("khong co gi");
  await expect(page.getByText("Không tìm thấy ghi chú phù hợp.")).toBeVisible();
});
