"use client";
import { asset } from "@/lib/base-path";
import { useEffect } from "react";
import { Toaster } from "sonner";
import { usePrefs } from "@/lib/stores";
import { initSession } from "@/lib/session";

function useApplyTheme() {
  const theme = usePrefs((s) => s.theme);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && mq.matches);
      document.documentElement.classList.toggle("dark", dark);
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0b0b10" : "#f6f6f8");
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);
}

export function Providers({ children }: { children: React.ReactNode }) {
  const locale = usePrefs((s) => s.locale);
  const theme = usePrefs((s) => s.theme);
  useApplyTheme();
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  useEffect(() => {
    void initSession();
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register(asset("/sw.js")).catch(() => {});
    }
  }, []);
  return (
    <>
      {children}
      <Toaster position="top-center" richColors theme={theme === "system" ? "system" : theme} />
    </>
  );
}
