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

test("notes: folder, tags, checklist, search, attachment", async ({ page }) => {
  await startLocal(page);
  await page.goto("/notes");
  await page.getByRole("button", { name: "Thư mục mới" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tên").fill("Học tập");
  await dialog.getByRole("button", { name: "Lưu" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: /Học tập/ })).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true); // no sideways scroll on phones

  await page.getByRole("button", { name: "Ghi chú mới" }).first().click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tiêu đề", { exact: true }).fill("Kế hoạch IELTS");
  await dialog.getByLabel("Tag").fill("ielts");
  await dialog.getByLabel("Tag").press("Enter");
  await expect(dialog.getByText("#ielts")).toBeVisible();
  await dialog.getByRole("textbox", { name: /Markdown/ }).fill("Mục tiêu tuần\n- [ ] Nghe 30 phút\n- [ ] Viết 1 bài Task 2");
  await expect(dialog.getByLabel("Thư mục")).toHaveValue(/.+/); // defaults to the open folder

  // attaching a file saves the note first
  await dialog.getByTestId("attach-input").setInputFiles({ name: "tu-vung.txt", mimeType: "text/plain", buffer: Buffer.from("abandon, abate") });
  await expect(dialog.getByText(/tu-vung\.txt/)).toBeVisible();

  // AI without a server key shows a clear message instead of fake output
  await dialog.getByRole("button", { name: "Tóm tắt" }).click();
  await expect(dialog.getByRole("alert").filter({ hasText: /khóa AI|đăng nhập|mạng/ })).toBeVisible();

  await dialog.getByRole("button", { name: "Lưu" }).click();
  await expect(dialog).toBeHidden();

  const card = page.getByTestId("note-card").filter({ hasText: "Kế hoạch IELTS" });
  await expect(card).toBeVisible();
  await expect(card.getByText("0/2")).toBeVisible();
  await card.getByRole("checkbox", { name: "checklist 1" }).click(); // saved to IndexedDB, then re-rendered
  await expect(card.getByText("1/2")).toBeVisible();

  // search by tag and accent-insensitive text, across folders
  await page.getByRole("button", { name: /Tất cả ghi chú/ }).click();
  const search = page.getByLabel("Tìm trong ghi chú");
  await search.fill("#ielts");
  await expect(page.getByTestId("note-card")).toHaveCount(1);
  await search.fill("ke hoach");
  await expect(page.getByTestId("note-card")).toHaveCount(1);
  await search.fill("không có gì");
  await expect(page.getByText("Không tìm thấy ghi chú phù hợp.")).toBeVisible();
  await search.fill("");

  // unfiled view excludes it; reload keeps everything
  await page.getByRole("button", { name: /Chưa phân loại/ }).click();
  await expect(page.getByTestId("note-card")).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("note-card").filter({ hasText: "Kế hoạch IELTS" }).getByText("1/2")).toBeVisible();
});

test("reading: search Open Library, log sessions, finish once for XP", async ({ page }) => {
  // Open Library is mocked so the test runs offline; the real app calls it directly.
  await page.route(/openlibrary\.org\/search\.json/, (route) =>
    route.fulfill({
      json: {
        docs: [
          { key: "/works/OL45804W", title: "Atomic Habits", author_name: ["James Clear"], isbn: ["9780735211292"], number_of_pages_median: 320, first_publish_year: 2018 },
        ],
      },
    }),
  );
  await page.route(/covers\.openlibrary\.org/, (route) => route.abort());
  await startLocal(page);
  await page.goto("/reading");
  await expect(page.getByText("Thư viện còn trống. Thêm cuốn sách đầu tiên.")).toBeVisible();
  await page.getByRole("button", { name: "Thêm sách" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Tìm theo tên hoặc ISBN" }).fill("9780735211292");
  await dialog.getByRole("button", { name: "Tìm theo tên hoặc ISBN" }).click();
  await dialog.getByRole("button", { name: /Atomic Habits/ }).click();
  await expect(dialog.getByLabel("Tên sách")).toHaveValue("Atomic Habits");
  await expect(dialog.getByLabel("Số trang")).toHaveValue("320");
  await dialog.getByLabel("Trạng thái").selectOption("reading");
  await dialog.getByRole("button", { name: "Lưu" }).click();
  await expect(dialog).toBeHidden();

  await page.getByTestId("book-card").filter({ hasText: "Atomic Habits" }).click();
  await expect(page.getByRole("heading", { name: "Atomic Habits" })).toBeVisible();
  await page.getByLabel("Đọc đến trang").fill("80");
  await page.getByLabel("Số phút").fill("30");
  await page.getByRole("button", { name: "Ghi phiên đọc" }).click();
  await expect(page.getByText("25%").first()).toBeVisible();
  await expect(page.getByText("0 → 80")).toBeVisible();

  // invalid page is rejected
  await page.getByLabel("Đọc đến trang").fill("999");
  await page.getByRole("button", { name: "Ghi phiên đọc" }).click();
  await expect(page.getByText("Trang không hợp lệ")).toBeVisible();

  await page.getByLabel("Nội dung trích dẫn").fill("You do not rise to the level of your goals.");
  await page.getByLabel("Trang", { exact: true }).fill("27");
  await page.getByRole("button", { name: "Thêm trích dẫn" }).click();
  await expect(page.getByText(/rise to the level/)).toBeVisible();

  const url = page.url();
  const before = await totalXp(page);
  await page.goto(url);
  await page.getByLabel("Trạng thái").selectOption("read");
  await expect(page.getByText("100%").first()).toBeVisible();
  await expect(page.getByText(/Hoàn thành:/)).toBeVisible();
  await expect.poll(() => totalXp(page)).toBe(before + 100);
  // un-finish and finish again: still only +100 in total
  await page.goto(url);
  await expect(page.getByText(/Hoàn thành:/)).toBeVisible();
  await page.getByLabel("Trạng thái").selectOption("reading");
  await expect(page.getByText(/Hoàn thành:/)).toBeHidden(); // saved before we continue
  await page.getByLabel("Trạng thái").selectOption("read");
  await expect(page.getByText(/Hoàn thành:/)).toBeVisible();
  await expect.poll(() => totalXp(page)).toBe(before + 100);

  await page.goto("/reading");
  await page.getByRole("tab", { name: /Đã đọc/ }).click();
  await expect(page.getByTestId("book-card")).toHaveCount(1);
  await expect(page.getByText("320").first()).toBeVisible(); // pages read this year
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
