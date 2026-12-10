# LifeUp – Daily Routine & Personal Growth

Ứng dụng web (PWA) quản lý lịch trình, thói quen, ghi chú và phát triển bản thân, có XP/level/streak.
Kế hoạch đầy đủ (PRD, sitemap, database, kiến trúc, lộ trình 7 giai đoạn): xem tài liệu kế hoạch trong dự án.

## Trạng thái

| Giai đoạn | Nội dung | Trạng thái |
| --- | --- | --- |
| 1. Nền tảng | Next.js + TS + Tailwind, sáng/tối, vi/en, responsive (sidebar / bottom bar), Supabase Auth, migration + RLS, IndexedDB offline + đồng bộ, PWA | Xong |
| 2. Lõi năng suất | Dashboard Bento, Lịch (ngày/tuần/tháng, kéo thả, lặp, nhắc nhở), Công việc, Thói quen (heatmap, streak, ngày nghỉ, freeze), XP/level/quest/badge, Ghi chú nhanh, Cài đặt | Xong |
| 3. Ghi chú + Đọc sách + AI | Thư mục, tag, checklist bấm được, tìm kiếm không dấu, đính kèm (≤25 MB, Supabase Storage), ghi âm, đọc chính tả, liên kết với công việc/sách; AI tóm tắt / gợi ý tag-thư mục / trích xuất công việc; thư viện sách (Open Library theo tên/ISBN, nhập tay, ảnh bìa), phiên đọc, %, trích dẫn, ghi chú chương, đánh giá, thống kê, câu hỏi ôn tập AI | Xong |
| 4. Gym | Thư viện 38 bài tập (nhóm cơ, dụng cụ, hướng dẫn vi/en, hình nhóm cơ), bài tập tự tạo, giáo án theo ngày trong tuần, ghi buổi tập (set/rep/kg, tự điền theo lần trước), đồng hồ nghỉ (âm báo + rung), kỷ lục tự động (tạ nặng nhất, 1RM Epley, rep, khối lượng), biểu đồ sức mạnh, phục hồi nhóm cơ, thời gian tập vào thẻ Thời gian | Xong |
| 5. Tiếng Anh cốt lõi | Lộ trình gốc B1→C2 (Level → Unit → Chapter → Lesson, hiện 12 bài, đủ 14 dạng bài: trắc nghiệm, điền từ, ghép cặp, sắp xếp câu, dịch Anh↔Việt, nghe chép, phát âm, đọc hiểu, ngữ pháp ngữ cảnh, tìm lỗi, viết, hội thoại, shadowing), giải thích tiếng Việt sau mỗi câu, kiểm tra đầu vào thích ứng 12 câu, từ điển 66 từ / 11 chủ đề (IPA UK/US, phát âm, ví dụ, collocation, đồng/trái nghĩa, họ từ), flashcard FSRS (Quên/Khó/Nhớ/Dễ), từ làm sai tự vào flashcard, XP bài học/ôn thẻ, phút học vào thẻ Thời gian, mục tiêu từ đã thuộc / bài đã xong | Xong |
| 6–7 | Media + AI tutor, Báo cáo, Google Calendar | Chưa làm |

## Chạy trên máy

```bash
npm install
cp .env.example .env.local   # điền Supabase nếu muốn đồng bộ; để trống vẫn chạy được
npm run dev                  # http://localhost:3000
```

Khi chưa có Supabase, chọn **"Dùng trên thiết bị này"** ở màn hình đăng nhập: dữ liệu lưu trong IndexedDB của trình duyệt.
Khi đăng nhập sau đó, toàn bộ dữ liệu trên máy được chuyển lên tài khoản.

## Kết nối Supabase (đồng bộ đa thiết bị)

1. Tạo project tại https://supabase.com (gói miễn phí đủ dùng).
2. SQL Editor → chạy lần lượt `supabase/migrations/0001_core.sql` rồi `0002_notes_reading.sql`, `0003_gym.sql`, `0004_english.sql` (bảng, RLS `user_id = auth.uid()`, trigger `updated_at`, realtime, bucket Storage riêng tư `attachments` chỉ cho phép thư mục `<user_id>/`).
3. Project Settings → API: chép `Project URL` và `anon public key` vào `.env.local`.
4. Authentication → URL Configuration: thêm `http://localhost:3000/login` và domain thật (vd `https://lifeup.vercel.app/login`) vào Redirect URLs.
5. (Tuỳ chọn) Authentication → Providers → Google: bật và điền OAuth client của Google Cloud.

## Bật AI (tuỳ chọn)

Thêm **một** trong hai khoá vào biến môi trường của server (`.env.local` hoặc Vercel), không bao giờ đặt tiền tố `NEXT_PUBLIC_`:

```
OPENAI_API_KEY=...      # mặc định model gpt-5.4-nano, đổi bằng OPENAI_MODEL
GEMINI_API_KEY=...      # mặc định model gemini-3.5-flash, đổi bằng GEMINI_MODEL
```

Route `/api/ai` chỉ phục vụ người đã đăng nhập Supabase (kiểm tra token) và giới hạn 40 yêu cầu/10 phút. Khi chạy thử không có Supabase, đặt `AI_ALLOW_LOCAL=true` để cho phép. Chưa có khoá thì nút AI báo rõ "Chưa cấu hình khóa AI", không trả kết quả giả.

Không có khoá bí mật nào nằm trong mã nguồn. `anon key` là khoá công khai; dữ liệu được bảo vệ bằng RLS.

## Kiến trúc ngắn gọn

- **Offline-first:** UI đọc/ghi IndexedDB (Dexie) → mỗi lần ghi thêm 1 dòng vào `outbox` → `SyncEngine` đẩy (upsert) lên Supabase, rồi kéo các dòng có `updated_at` mới hơn. Thay đổi từ thiết bị khác đến qua Realtime, khi focus/online và mỗi 60 giây.
- **XP không cộng trùng:** id của `xp_events` là UUIDv5 từ (người dùng, loại, nguồn, ngày) + ràng buộc `unique` ở server. Đánh dấu xong → bỏ → đánh dấu lại không bao giờ cộng 2 lần, kể cả từ 2 thiết bị.
- **Module:** `src/features/<module>/{components,lib}`; logic thuần trong `lib/` có unit test.

## Kiểm thử

```bash
npm test                      # Vitest: XP, streak, thói quen, lặp lịch, đồng bộ ghi chú, sách, AI prompt, gym, chấm điểm tiếng Anh / kiểm tra đầu vào / FSRS (68 test)
npx playwright install chromium
npm run build && npm run test:e2e   # Playwright: desktop, tablet (iPad), điện thoại
```

## Deploy

Vercel: import repo, thêm 2 biến `NEXT_PUBLIC_SUPABASE_*`, deploy. Sau đó mở trên iPad/Xiaomi Pad → "Thêm vào màn hình chính" để dùng như app.

## Giới hạn hiện tại

- Nhắc nhở chạy khi app đang mở (hoặc PWA đang chạy nền). Nhắc khi app đóng hẳn cần Web Push, làm ở giai đoạn 7.
- Google Calendar, video/podcast và AI tutor tiếng Anh chưa có trong bản này (giai đoạn 6–7).
- Phát âm / shadowing dùng nhận giọng nói của trình duyệt (Chrome, Edge, Safari). Trình duyệt không hỗ trợ thì được bỏ qua câu đó và câu bỏ qua không tính điểm. Nghe/đọc dùng giọng đọc có sẵn của máy (en-GB / en-US).
- Tìm sách dùng Open Library (miễn phí, không cần khoá) gọi trực tiếp từ trình duyệt; sách tiếng Việt ít dữ liệu thì nhập tay.
- Đọc chính tả dùng Web Speech API: chạy tốt trên Chrome/Edge/Safari; Firefox chưa hỗ trợ nên nút sẽ ẩn.

## Deploy lên GitHub Pages

Workflow `.github/workflows/pages.yml` tự build bản tĩnh (`STATIC_EXPORT=true`) và đưa lên GitHub Pages mỗi khi push vào `main`.
Bật một lần: Settings → Pages → Source: **GitHub Actions**. Link: `https://<owner>.github.io/<repo>/`.

Bản Pages là web tĩnh: dữ liệu lưu trên thiết bị (IndexedDB), không có `/api/ai` (tính năng AI cần server, ví dụ Vercel).
Trang chi tiết dùng query string (`/gym/workout?id=…`, `/english/lesson?id=…`) để build tĩnh được.
