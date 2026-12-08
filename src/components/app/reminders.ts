"use client";
import { useEffect } from "react";
import { toast } from "sonner";
import { getDB } from "@/lib/db/db";
import { getCurrentUser } from "@/lib/db/repo";
import { toDateKey } from "@/lib/dates";
import { translate } from "@/lib/i18n";
import { usePrefs, useSession } from "@/lib/stores";
import { expandTask } from "@/features/tasks/lib/recurrence";
import { isLogDone, isScheduled } from "@/features/habits/lib/habit-logic";

const SENT_KEY = "lifeup-reminders-sent";

function sentSet(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(SENT_KEY) || "[]") as string[];
    return new Set(raw.slice(-300));
  } catch {
    return new Set();
  }
}
function markSent(set: Set<string>, key: string) {
  set.add(key);
  localStorage.setItem(SENT_KEY, JSON.stringify([...set].slice(-300)));
}

async function show(title: string, body: string, tag: string) {
  toast(title, { description: body, duration: 8000 });
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(title, { body, tag, icon: "/icon-192.png" });
    else new Notification(title, { body, tag, icon: "/icon-192.png" });
  } catch {
    /* notifications unsupported */
  }
}

/** Checks every 30 s while the app is open: task reminders and habit reminder times. */
export async function checkReminders(now = new Date()) {
  const db = getDB();
  const uid = getCurrentUser();
  const locale = usePrefs.getState().locale;
  const sent = sentSet();
  const today = toDateKey(now);

  const tasks = (await db.tasks.where("user_id").equals(uid).toArray()).filter((t) => !t.deleted_at && t.reminder_minutes != null && t.start_at);
  const occs = await db.task_occurrences.where("user_id").equals(uid).toArray();
  const windowEnd = new Date(now.getTime() + 61 * 60000);
  for (const t of tasks) {
    for (const o of expandTask(t, new Date(now.getTime() - 60000), windowEnd)) {
      const fireAt = o.start.getTime() - t.reminder_minutes! * 60000;
      if (now.getTime() < fireAt || now.getTime() > o.start.getTime() + 60000) continue;
      const done = t.rrule ? occs.some((x) => x.task_id === t.id && x.occurrence_date === o.date && x.status === "done" && !x.deleted_at) : t.status === "done";
      const key = `t|${t.id}|${o.start.toISOString()}`;
      if (done || sent.has(key)) continue;
      markSent(sent, key);
      const mins = Math.max(0, Math.round((o.start.getTime() - now.getTime()) / 60000));
      await show(translate(locale, "notif.reminder"), `${t.title} · ${translate(locale, "notif.startsIn", { n: mins })}`, key);
    }
  }

  const habits = (await db.habits.where("user_id").equals(uid).toArray()).filter((h) => !h.deleted_at && !h.archived && h.reminder_time);
  const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  for (const h of habits) {
    if (!isScheduled(h, today) || hhmm < h.reminder_time!.slice(0, 5)) continue;
    const key = `h|${h.id}|${today}`;
    if (sent.has(key)) continue;
    const log = await db.habit_logs.where("[habit_id+log_date]").equals([h.id, today]).first();
    if (log && !log.deleted_at && (isLogDone(h, log) || log.status === "rest")) continue;
    // only fire within 30 minutes of the reminder time, not hours later on first open
    const [rh, rm] = h.reminder_time!.split(":").map(Number);
    if (now.getHours() * 60 + now.getMinutes() - (rh * 60 + rm) > 30) continue;
    markSent(sent, key);
    await show(translate(locale, "notif.reminder"), h.name, key);
  }
}

export function useReminders() {
  const mode = useSession((s) => s.mode);
  useEffect(() => {
    if (mode !== "local" && mode !== "cloud") return;
    void checkReminders();
    const id = setInterval(() => void checkReminders(), 30_000);
    return () => clearInterval(id);
  }, [mode]);
}
