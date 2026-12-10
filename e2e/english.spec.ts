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

const check = (page: Page) => page.getByRole("button", { name: "Kiểm tra" }).click();
const next = (page: Page) => page.getByRole("button", { name: "Tiếp", exact: true }).click();

async function playLessonB1(page: Page, firstWrong = false) {
  await page.goto("/english/lesson?id=b1-1-1");
  await page.getByRole("button", { name: "Bắt đầu" }).click();
  // 1 multiple choice
  await page.getByRole("radio", { name: firstWrong ? "commute" : "commutes", exact: true }).click();
  await check(page);
  await expect(page.getByRole("status")).toContainText(firstWrong ? "Chưa đúng" : "Chính xác!");
  await next(page);
  // 2 fill in the blank (contraction accepted)
  await page.getByLabel("Nhập câu trả lời").fill("don't drink");
  await check(page);
  await expect(page.getByRole("status")).toContainText("Chính xác!");
  await next(page);
  // 3 reorder by tapping words
  const bank = page.getByTestId("reorder-bank");
  for (const w of "She always checks the sensors before the shift".split(" ")) await bank.getByRole("button", { name: w, exact: true, disabled: false }).first().click();
  await check(page);
  await expect(page.getByRole("status")).toContainText("Chính xác!");
  await next(page);
  // 4 grammar in context
  await page.getByRole("radio", { name: "is never", exact: true }).click();
  await check(page);
  await next(page);
  // 5 find the mistake
  await page.getByRole("button", { name: "don't", exact: true }).click();
  await check(page);
  await expect(page.getByRole("status")).toContainText("Chính xác!");
  await next(page);
  // 6 translate (case and punctuation ignored)
  await page.getByLabel("Nhập câu trả lời").fill("i usually buy groceries on sundays");
  await check(page);
  await expect(page.getByRole("status")).toContainText("Chính xác!");
  await next(page);
  // 7 pronunciation: skipped (no microphone in tests) and not scored
  await page.getByRole("button", { name: "Bỏ qua" }).click();
  await expect(page.getByText("Đã bỏ qua")).toBeVisible();
  await next(page);
  await expect(page.getByRole("heading", { name: "Kết thúc bài học" })).toBeVisible();
}

test("english: lesson with 14-type UI → score, XP once, path shows completion", async ({ page }) => {
  await startLocal(page);
  await playLessonB1(page);
  await expect(page.getByTestId("lesson-score")).toHaveText("100%");
  await expect(page.getByText("Đạt — bài học đã hoàn thành")).toBeVisible();
  expect(await totalXp(page)).toBe(25); // 20 complete + 5 perfect

  // retrying never pays again
  await playLessonB1(page);
  expect(await totalXp(page)).toBe(25);

  await page.goto("/english");
  await expect(page.getByTestId("lesson-b1-1-1")).toContainText("Cao nhất 100%");
  await expect(page.getByTestId("lesson-b1-1-1")).toContainText("✓");
});

test("english: placement test sets the level", async ({ page }) => {
  await startLocal(page);
  await page.goto("/english");
  await expect(page.getByText("Chưa xác định trình độ")).toBeVisible();
  await page.getByRole("link", { name: /Làm bài kiểm tra đầu vào/ }).click();
  await page.getByRole("button", { name: "Bắt đầu" }).click();
  for (let i = 0; i < 12; i++) {
    await expect(page.getByText(`Câu ${i + 1}/12`)).toBeVisible();
    await page.getByRole("radio").first().click();
    await page.getByRole("button", { name: "Tiếp" }).click();
  }
  await expect(page.getByTestId("placement-result")).toContainText(/Trình độ đề xuất: (B1|B2|C1|C2)/);
  const level = (await page.getByTestId("placement-result").innerText()).match(/(B1|B2|C1|C2)/)![1];
  await page.getByRole("link", { name: "Về lộ trình" }).click();
  await expect(page.getByTestId("cefr-level")).toHaveText(level);
});

test("english: missed words go to flashcards; FSRS review pays 1 XP", async ({ page }) => {
  await startLocal(page);
  await playLessonB1(page, true); // first answer wrong → its words become cards
  await page.goto("/english/review");
  await expect(page.getByText("2 thẻ")).toBeVisible();

  // a vocabulary word can be added from the dictionary too
  await page.goto("/english/vocab");
  await page.getByLabel("Tìm từ (Anh hoặc Việt)").fill("viec vat");
  await page.getByRole("button", { name: /chore/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Thêm vào flashcard" }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Đã có trong flashcard" })).toBeDisabled();
  await page.keyboard.press("Escape");

  const before = await totalXp(page);
  await page.goto("/english/review");
  await expect(page.getByTestId("queue-left")).toHaveText("3");
  await page.getByRole("button", { name: "Lật thẻ" }).click();
  await expect(page.getByTestId("card-back")).toBeVisible();
  await page.getByRole("button", { name: /^Dễ/ }).click();
  await expect(page.getByTestId("queue-left")).toHaveText("2");
  await expect(page.getByRole("button", { name: "Lật thẻ" })).toBeEnabled(); // review saved
  expect(await totalXp(page)).toBe(before + 1);
});
