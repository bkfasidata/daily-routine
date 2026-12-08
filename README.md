# LifeUp – Daily Routine & Personal Growth

Ứng dụng web (PWA) quản lý lịch trình, thói quen, ghi chú và phát triển bản thân, có XP/level/streak.
Kế hoạch đầy đủ (PRD, sitemap, database, kiến trúc, lộ trình 7 giai đoạn): xem tài liệu kế hoạch trong dự án.

## Trạng thái

| Giai đoạn | Nội dung | Trạng thái |
| --- | --- | --- |
| 1. Nền tảng | Next.js + TS + Tailwind, sáng/tối, vi/en, responsive (sidebar / bottom bar), Supabase Auth, migration + RLS, IndexedDB offline + đồng bộ, PWA | Xong |
| 2. Lõi năng suất | Dashboard Bento, Lịch (ngày/tuần/tháng, kéo thả, lặp, nhắc nhở), Công việc, Thói quen (heatmap, streak, ngày nghỉ, freeze), XP/level/quest/badge, Ghi chú nhanh, Cài đặt | Xong |
| 3–7 | Ghi chú đầy đủ, Đọc sách, Gym, English, AI, Báo cáo, Google Calendar | Chưa làm |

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
2. SQL Editor → dán và chạy `supabase/migrations/0001_core.sql` (tạo bảng, RLS `user_id = auth.uid()`, trigger `updated_at`, realtime).
3. Project Settings → API: chép `Project URL` và `anon public key` vào `.env.local`.
4. Authentication → URL Configuration: thêm `http://localhost:3000/login` và domain thật (vd `https://lifeup.vercel.app/login`) vào Redirect URLs.
5. (Tuỳ chọn) Authentication → Providers → Google: bật và điền OAuth client của Google Cloud.

Không có khoá bí mật nào nằm trong mã nguồn. `anon key` là khoá công khai; dữ liệu được bảo vệ bằng RLS.

## Kiến trúc ngắn gọn

- **Offline-first:** UI đọc/ghi IndexedDB (Dexie) → mỗi lần ghi thêm 1 dòng vào `outbox` → `SyncEngine` đẩy (upsert) lên Supabase, rồi kéo các dòng có `updated_at` mới hơn. Thay đổi từ thiết bị khác đến qua Realtime, khi focus/online và mỗi 60 giây.
- **XP không cộng trùng:** id của `xp_events` là UUIDv5 từ (người dùng, loại, nguồn, ngày) + ràng buộc `unique` ở server. Đánh dấu xong → bỏ → đánh dấu lại không bao giờ cộng 2 lần, kể cả từ 2 thiết bị.
- **Module:** `src/features/<module>/{components,lib}`; logic thuần trong `lib/` có unit test.

## Kiểm thử

```bash
npm test                      # Vitest: XP, streak, thói quen, lặp lịch, đồng bộ (29 test)
npx playwright install chromium
npm run build && npm run test:e2e   # Playwright: desktop, tablet (iPad), điện thoại
```

## Deploy

Vercel: import repo, thêm 2 biến `NEXT_PUBLIC_SUPABASE_*`, deploy. Sau đó mở trên iPad/Xiaomi Pad → "Thêm vào màn hình chính" để dùng như app.

## Giới hạn hiện tại

- Nhắc nhở chạy khi app đang mở (hoặc PWA đang chạy nền). Nhắc khi app đóng hẳn cần Web Push, làm ở giai đoạn 7.
- Google Calendar, AI, Reading, Gym, English chưa có trong bản này (giai đoạn 3–7).
