export interface AchievementStats {
  tasksDone: number;
  longestStreak: number;
  longestHabitStreak: number;
  level: number;
  totalXp: number;
  checkins: number;
  focusMinutes: number;
}

export interface AchievementDef {
  code: string;
  icon: string;
  color: string;
  title: { vi: string; en: string };
  desc: { vi: string; en: string };
  test: (s: AchievementStats) => boolean;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { code: "first_task", icon: "check", color: "#22c55e", title: { vi: "Khởi đầu", en: "First step" }, desc: { vi: "Hoàn thành công việc đầu tiên", en: "Complete your first task" }, test: (s) => s.tasksDone >= 1 },
  { code: "tasks_50", icon: "list-checks", color: "#16a34a", title: { vi: "Người làm việc", en: "Doer" }, desc: { vi: "Hoàn thành 50 công việc", en: "Complete 50 tasks" }, test: (s) => s.tasksDone >= 50 },
  { code: "tasks_200", icon: "rocket", color: "#15803d", title: { vi: "Cỗ máy năng suất", en: "Productivity machine" }, desc: { vi: "Hoàn thành 200 công việc", en: "Complete 200 tasks" }, test: (s) => s.tasksDone >= 200 },
  { code: "streak_7", icon: "flame", color: "#f97316", title: { vi: "Một tuần bền bỉ", en: "One steady week" }, desc: { vi: "Chuỗi 7 ngày", en: "7-day streak" }, test: (s) => s.longestStreak >= 7 },
  { code: "streak_30", icon: "flame", color: "#ea580c", title: { vi: "Một tháng kỷ luật", en: "Disciplined month" }, desc: { vi: "Chuỗi 30 ngày", en: "30-day streak" }, test: (s) => s.longestStreak >= 30 },
  { code: "streak_100", icon: "crown", color: "#c2410c", title: { vi: "Trăm ngày", en: "Hundred days" }, desc: { vi: "Chuỗi 100 ngày", en: "100-day streak" }, test: (s) => s.longestStreak >= 100 },
  { code: "habit_21", icon: "repeat", color: "#8b5cf6", title: { vi: "Thói quen thành hình", en: "Habit formed" }, desc: { vi: "Một thói quen đạt chuỗi 21", en: "Any habit reaches a 21 streak" }, test: (s) => s.longestHabitStreak >= 21 },
  { code: "checkins_100", icon: "calendar-check", color: "#7c3aed", title: { vi: "100 lần check-in", en: "100 check-ins" }, desc: { vi: "100 lần hoàn thành thói quen", en: "Complete habits 100 times" }, test: (s) => s.checkins >= 100 },
  { code: "xp_1000", icon: "star", color: "#eab308", title: { vi: "Nghìn XP", en: "1,000 XP" }, desc: { vi: "Tích lũy 1.000 XP", en: "Earn 1,000 XP" }, test: (s) => s.totalXp >= 1000 },
  { code: "level_5", icon: "medal", color: "#0ea5e9", title: { vi: "Cấp 5", en: "Level 5" }, desc: { vi: "Đạt cấp 5", en: "Reach level 5" }, test: (s) => s.level >= 5 },
  { code: "level_10", icon: "trophy", color: "#0284c7", title: { vi: "Cấp 10", en: "Level 10" }, desc: { vi: "Đạt cấp 10", en: "Reach level 10" }, test: (s) => s.level >= 10 },
  { code: "focus_1000", icon: "timer", color: "#14b8a6", title: { vi: "1.000 phút tập trung", en: "1,000 focus minutes" }, desc: { vi: "1.000 phút gym, đọc, tiếng Anh", en: "1,000 min of gym, reading, English" }, test: (s) => s.focusMinutes >= 1000 },
];

export function unlockedCodes(stats: AchievementStats): string[] {
  return ACHIEVEMENTS.filter((a) => a.test(stats)).map((a) => a.code);
}
