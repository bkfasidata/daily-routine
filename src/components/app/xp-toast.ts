"use client";
import { toast } from "sonner";
import { translate } from "@/lib/i18n";
import { usePrefs } from "@/lib/stores";

/** Show the XP change of an action (nothing when 0, e.g. a repeated completion). */
export function notifyXp(delta: number) {
  if (!delta) return;
  const locale = usePrefs.getState().locale;
  if (delta > 0) toast.success(translate(locale, "xp.gained", { n: delta }), { duration: 1800 });
  else toast(`${delta} XP`, { duration: 1500 });
}
