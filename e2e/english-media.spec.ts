import { expect, test, type Page } from "@playwright/test";

async function startLocal(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: /Dùng trên thiết bị này/ }).click();
  await expect(page).toHaveURL(/\/$/);
}

// third-party players and files are not reachable from tests
async function blockThirdParty(page: Page) {
  await page.route(/youtube\.com|ytimg\.com|cdn\.example\.com/, (r) => r.abort());
}

test("video: save by link, transcript words → flashcards", async ({ page }) => {
  await blockThirdParty(page);
  await page.route(/\/api\/media\/oembed/, (r) => r.fulfill({ json: { id: "dQw4w9WgXcQ", title: "How grippers work", channel: "Robot Lab", thumbnail: "https://i.ytimg.com/vi/x/hq.jpg" } }));
  await startLocal(page);
  await page.goto("/english/media");
  await page.getByLabel("Link video YouTube").fill("not a link");
  await page.getByRole("button", { name: "Lưu video" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Link YouTube không hợp lệ." })).toBeVisible();
  await page.getByLabel("Link video YouTube").fill("https://youtu.be/dQw4w9WgXcQ?si=x");
  await page.getByRole("button", { name: "Lưu video" }).click();
  await expect(page).toHaveURL(/\/english\/media\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "How grippers work" })).toBeVisible();

  await page.getByLabel("Transcript").fill("The gripper holds the part. We must meet the deadline.");
  await page.getByRole("button", { name: "Xong", exact: true }).click();
  const tr = page.getByTestId("transcript");
  await tr.getByRole("button", { name: "gripper", exact: true }).click();
  const dlg = page.getByRole("dialog");
  await expect(dlg).toContainText("The gripper holds the part.");
  await dlg.getByLabel("Nghĩa (tiếng Việt)").fill("tay kẹp");
  await dlg.getByRole("button", { name: "Thêm vào flashcard" }).click();
  await expect(dlg).toBeHidden();
  await tr.getByRole("button", { name: "deadline", exact: true }).click();
  await expect(dlg).toContainText("Có trong từ điển LifeUp");
  await dlg.getByRole("button", { name: "Thêm vào flashcard" }).click();
  await expect(dlg).toBeHidden();

  // AI is not configured on this server: the app says so instead of failing silently
  await page.getByRole("button", { name: "AI lọc từ vựng đáng học" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "OPENAI_API_KEY" })).toBeVisible();

  await page.goto("/english/review");
  await expect(page.getByText("2 thẻ")).toBeVisible();
  await page.goto("/english/media");
  await expect(page.getByTestId("media-card")).toContainText("How grippers work");
});

test("podcast: follow RSS, open an episode with speed controls", async ({ page }) => {
  await blockThirdParty(page);
  await page.route(/\/api\/media\/rss/, (r) =>
    r.fulfill({
      json: {
        title: "Engineering English",
        description: "Weekly",
        image: null,
        link: null,
        episodes: [{ guid: "ep-2", title: "Ep 2: Sensors", audioUrl: "https://cdn.example.com/ep2.mp3", link: null, publishedAt: "2026-12-01T08:00:00.000Z", durationSec: 750, description: "" }],
      },
    }),
  );
  await startLocal(page);
  await page.goto("/english/media");
  await page.getByRole("button", { name: "Podcast" }).click();
  await page.getByLabel("Link RSS của podcast").fill("https://feeds.example.com/eng.xml");
  await page.getByRole("button", { name: "Theo dõi", exact: true }).click();
  await expect(page.getByTestId("feed")).toHaveText(/Engineering English/);
  await expect(page.getByTestId("episode")).toContainText("12:30");
  await page.getByTestId("episode").getByRole("button", { name: "Nghe" }).click();
  await expect(page).toHaveURL(/\/english\/media\//);
  await expect(page.getByTestId("audio")).toHaveAttribute("src", "https://cdn.example.com/ep2.mp3");
  await page.getByRole("button", { name: "1.25×" }).click();
  await expect(page.getByRole("button", { name: "1.25×" })).toHaveAttribute("aria-pressed", "true");
  expect(await page.getByTestId("audio").evaluate((a: HTMLAudioElement) => a.playbackRate)).toBe(1.25);
  await page.getByRole("button", { name: "Đánh dấu đã xong" }).click();
  await expect(page.getByRole("button", { name: "Đã xong" })).toHaveAttribute("aria-pressed", "true");
});

test("AI tutor: conversation with corrections is saved; writing check", async ({ page }) => {
  await page.route(/\/api\/ai$/, async (r) => {
    const body = r.request().postDataJSON() as { task: string; text: string; scenario?: string };
    if (body.task === "tutor_chat")
      return r.fulfill({ json: { task: "tutor_chat", reply: `Interesting! Why did you choose ${body.scenario}?`, corrections: [{ wrong: "I go", right: "I went", note: "Dùng quá khứ đơn cho yesterday." }] } });
    if (body.task === "writing_feedback") return r.fulfill({ json: { task: "writing_feedback", score: 72, corrected: "I went to work yesterday.", comments: [{ issue: "go → went", suggestion: "past simple" }], summary: "Khá tốt." } });
    return r.fulfill({ status: 400, json: { error: "task" } });
  });
  await startLocal(page);
  await page.goto("/english/tutor");
  await page.getByLabel("Tình huống").selectOption("meeting");
  await page.getByRole("button", { name: "Hội thoại mới" }).click();
  const box = page.getByLabel("Viết bằng tiếng Anh… (hoặc bấm mic để nói)");
  await box.fill("I go to the office yesterday");
  await box.press("Enter");
  const log = page.getByTestId("chat-log");
  await expect(log).toContainText("Why did you choose meeting?");
  await expect(page.getByTestId("corrections")).toContainText("I went");
  await expect(box).toHaveValue("");

  await page.reload();
  await page.getByRole("button", { name: /Họp công việc/ }).click();
  await expect(page.getByTestId("chat-log")).toContainText("I go to the office yesterday");

  await page.getByRole("button", { name: "Chấm bài viết" }).click();
  await page.getByLabel("Đề bài").fill("Describe your day");
  await page.getByLabel("Bài viết của bạn").fill("I go to work yesterday and I fix two robots.");
  await page.getByRole("button", { name: "Chấm bài" }).click();
  await expect(page.getByTestId("writing-feedback")).toContainText("72/100");
  await expect(page.getByTestId("writing-feedback")).toContainText("I went to work yesterday.");
});
