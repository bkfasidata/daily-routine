"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Award, BookOpen, CalendarDays, Cloud, Dumbbell, CloudOff, HardDrive, Languages, LayoutDashboard, ListTodo, Loader2, MoreHorizontal, Plus, Repeat, Settings,
  StickyNote, Timer, TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Branch } from "@/components/ui/botanical";
import { Dialog } from "@/components/ui/dialog";
import { useT, type MessageKey } from "@/lib/i18n";
import { useSession, useUi } from "@/lib/stores";
import { cn } from "@/lib/utils";
import { TaskForm } from "@/features/tasks/components/task-form";
import { HabitForm } from "@/features/habits/components/habit-form";
import { NoteForm } from "@/features/notes/components/note-form";
import { TimeLogForm } from "./forms";
import { useReminders } from "./reminders";
import { RestTimerBar } from "@/features/gym/components/rest-timer";

const NAV: Array<{ href: string; key: MessageKey; icon: React.ComponentType<{ className?: string }> }> = [
  { href: "/", key: "nav.dashboard", icon: LayoutDashboard },
  { href: "/calendar", key: "nav.calendar", icon: CalendarDays },
  { href: "/tasks", key: "nav.tasks", icon: ListTodo },
  { href: "/habits", key: "nav.habits", icon: Repeat },
  { href: "/notes", key: "nav.notes", icon: StickyNote },
  { href: "/reading", key: "nav.reading", icon: BookOpen },
  { href: "/gym", key: "nav.gym", icon: Dumbbell },
  { href: "/english", key: "nav.english", icon: Languages },
  { href: "/achievements", key: "nav.achievements", icon: Award },
  { href: "/settings", key: "nav.settings", icon: Settings },
];

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path.startsWith(href);
}

function SyncBadge() {
  const t = useT();
  const { syncStatus, syncDetail, mode } = useSession();
  const map = {
    idle: { icon: Cloud, cls: "text-emerald-500" },
    syncing: { icon: Loader2, cls: "animate-spin text-primary" },
    offline: { icon: CloudOff, cls: "text-amber-500" },
    error: { icon: TriangleAlert, cls: "text-red-500" },
    local: { icon: HardDrive, cls: "text-muted-foreground" },
  } as const;
  const s = mode === "local" ? "local" : syncStatus;
  const { icon: I, cls } = map[s];
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground" title={syncDetail ?? t(`sync.${s}`)}>
      <I className={cn("size-4", cls)} />
      <span className="hidden lg:inline">{t(`sync.${s}`)}</span>
    </span>
  );
}

function QuickAddHost() {
  const t = useT();
  const { quickAdd, openQuickAdd } = useUi();
  const close = () => openQuickAdd(null);
  const titles = { task: t("task.new"), habit: t("habit.new"), time: t("time.log"), note: t("notes.quick") } as const;
  return (
    <Dialog open={quickAdd !== null} onOpenChange={(o) => !o && close()} title={quickAdd ? titles[quickAdd] : ""}>
      {quickAdd === "task" && <TaskForm onDone={close} />}
      {quickAdd === "habit" && <HabitForm onDone={close} />}
      {quickAdd === "time" && <TimeLogForm onDone={close} />}
      {quickAdd === "note" && <NoteForm quick onDone={close} />}
    </Dialog>
  );
}

export function QuickAddMenu({ align = "right" }: { align?: "right" | "center" }) {
  const t = useT();
  const open = useUi((s) => s.openQuickAdd);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      if (e.key.toLowerCase() === "n" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setMenu((m) => !m);
      }
      if (e.key === "Escape") setMenu(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const items = [
    { k: "task" as const, label: t("quick.task"), icon: ListTodo },
    { k: "habit" as const, label: t("quick.habit"), icon: Repeat },
    { k: "note" as const, label: t("quick.note"), icon: StickyNote },
    { k: "time" as const, label: t("quick.time"), icon: Timer },
  ];
  return (
    <div className="relative">
      <Button size="icon" className="rounded-2xl shadow-lg shadow-primary/30" onClick={() => setMenu((m) => !m)} aria-label={t("quick.title")} aria-expanded={menu}>
        <Plus className={cn("transition-transform", menu && "rotate-45")} />
      </Button>
      <AnimatePresence>
        {menu && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setMenu(false)} />
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.15 }}
              role="menu"
              aria-label={t("quick.title")}
              className={cn(
                "absolute z-50 w-52 rounded-2xl border border-border bg-card p-1.5 shadow-xl",
                align === "right" ? "right-0 top-12" : "bottom-14 left-1/2 -translate-x-1/2",
              )}
            >
              {items.map(({ k, label, icon: I }) => (
                <button key={k} role="menuitem" onClick={() => (setMenu(false), open(k))} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-muted">
                  <I className="size-4 text-muted-foreground" />
                  {label}
                </button>
              ))}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const t = useT();
  const path = usePathname();
  const router = useRouter();
  const mode = useSession((s) => s.mode);
  const [more, setMore] = useState(false);
  useReminders();

  useEffect(() => {
    if (mode === "signed-out") router.replace("/login");
  }, [mode, router]);

  if (mode === "loading" || mode === "signed-out") {
    return (
      <div className="grid min-h-dvh place-items-center" aria-busy="true">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  const mobileMain = NAV.filter((n) => ["/", "/calendar", "/habits", "/english"].includes(n.href));
  const mobileMore = NAV.filter((n) => !["/", "/calendar", "/habits", "/english"].includes(n.href));

  return (
    <div className="flex min-h-dvh">
      {/* sidebar: tablet + desktop */}
      <aside className="sticky top-0 hidden h-dvh w-20 shrink-0 flex-col border-r border-border bg-card px-3 py-5 md:flex xl:w-60">
        <Link href="/" className="mb-6 flex items-center gap-2 px-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" className="size-9" />
          <span className="hidden text-lg font-bold tracking-tight xl:inline">LifeUp</span>
        </Link>
        <nav className="flex flex-1 flex-col gap-1">
          {NAV.map(({ href, key, icon: I }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "relative flex items-center justify-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground xl:justify-start",
                isActive(path, href) && "text-primary",
              )}
              title={t(key)}
            >
              {isActive(path, href) && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-xl bg-sage-soft" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
              <I className="relative size-5" />
              <span className="relative hidden xl:inline">{t(key)}</span>
            </Link>
          ))}
        </nav>
        <Branch className="pointer-events-none mx-auto mb-4 hidden h-24 opacity-70 xl:block" />
        <div className="flex justify-center xl:justify-start xl:px-3">
          <SyncBadge />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-background/85 px-4 py-3 backdrop-blur md:px-8">
          <Link href="/" className="flex items-center gap-2 md:hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.svg" alt="" className="size-8" />
            <span className="font-bold">LifeUp</span>
          </Link>
          <span className="hidden text-sm font-semibold md:block">{t(NAV.find((n) => isActive(path, n.href))?.key ?? "nav.dashboard")}</span>
          <div className="flex items-center gap-3">
            <span className="md:hidden">
              <SyncBadge />
            </span>
            <span className="hidden md:block">
              <QuickAddMenu />
            </span>
          </div>
        </header>
        <AnimatePresence mode="wait">
          <motion.main key={path} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }} className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-28 pt-5 md:px-8 md:pb-10">
            {children}
          </motion.main>
        </AnimatePresence>
      </div>

      {/* bottom bar: phones */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/90 backdrop-blur md:hidden">
        <div className="grid grid-cols-6 items-center px-1 py-1.5">
          {mobileMain.slice(0, 2).map(({ href, key, icon: I }) => (
            <Link key={href} href={href} className={cn("flex flex-col items-center gap-0.5 py-1 text-[11px]", isActive(path, href) ? "text-primary" : "text-muted-foreground")}>
              <I className="size-5" />
              {t(key)}
            </Link>
          ))}
          <div className="flex justify-center">
            <QuickAddMenu align="center" />
          </div>
          {mobileMain.slice(2).map(({ href, key, icon: I }) => (
            <Link key={href} href={href} className={cn("flex flex-col items-center gap-0.5 py-1 text-[11px]", isActive(path, href) ? "text-primary" : "text-muted-foreground")}>
              <I className="size-5" />
              {t(key)}
            </Link>
          ))}
          <button onClick={() => setMore(true)} className={cn("flex flex-col items-center gap-0.5 py-1 text-[11px]", mobileMore.some((n) => isActive(path, n.href)) ? "text-primary" : "text-muted-foreground")}>
            <MoreHorizontal className="size-5" />
            {t("nav.more")}
          </button>
        </div>
      </nav>
      <Dialog open={more} onOpenChange={setMore} title={t("nav.more")}>
        <div className="grid grid-cols-2 gap-2">
          {mobileMore.map(({ href, key, icon: I }) => (
            <Link key={href} href={href} onClick={() => setMore(false)} className="flex items-center gap-3 rounded-2xl border border-border p-4 text-sm font-medium hover:bg-muted">
              <I className="size-5 text-primary" />
              {t(key)}
            </Link>
          ))}
        </div>
      </Dialog>
      <QuickAddHost />
      <RestTimerBar />
    </div>
  );
}
