"use client";
import { asset } from "@/lib/base-path";
import { useEffect, useState } from "react";
import { Branch, ZenStones } from "@/components/ui/botanical";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { useT } from "@/lib/i18n";
import { getSupabase, isCloudConfigured } from "@/lib/supabase/client";
import { enterLocal } from "@/lib/session";
import { usePrefs, useSession } from "@/lib/stores";

export default function LoginPage() {
  const t = useT();
  const router = useRouter();
  const mode = useSession((s) => s.mode);
  const { locale, setLocale } = usePrefs();
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "info"; text: string } | null>(null);
  const configured = isCloudConfigured();

  useEffect(() => {
    if (mode === "cloud" || mode === "local") router.replace("/");
  }, [mode, router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    if (password.length < 8) return setMsg({ kind: "error", text: t("auth.pwShort") });
    setBusy(true);
    setMsg(null);
    const res = isSignUp
      ? await sb.auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/login` } })
      : await sb.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (res.error) return setMsg({ kind: "error", text: res.error.message });
    if (isSignUp && !res.data.session) setMsg({ kind: "info", text: t("auth.checkEmail") });
  };

  const google = async () => {
    const sb = getSupabase();
    if (!sb) return;
    const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${location.origin}/login` } });
    if (error) setMsg({ kind: "error", text: error.message });
  };

  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute -left-32 -top-32 size-96 rounded-full bg-sage-soft blur-3xl" />
      <Branch className="pointer-events-none absolute -left-4 bottom-6 h-48 -scale-x-100 opacity-80 sm:left-10 sm:h-64" />
      <ZenStones className="pointer-events-none absolute -right-6 top-8 h-32 opacity-80 sm:right-12 sm:h-44" />
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="relative w-full max-w-md rounded-3xl border border-border/70 bg-card p-6 shadow-soft sm:p-8">
        <div className="mb-6 flex items-center justify-between">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={asset("/icon.svg")} alt="LifeUp" className="size-11" />
          <div className="flex rounded-xl bg-muted p-1 text-xs">
            {(["vi", "en"] as const).map((l) => (
              <button key={l} onClick={() => setLocale(l)} className={`rounded-lg px-2.5 py-1 font-medium ${locale === l ? "bg-card shadow-sm" : "text-muted-foreground"}`}>
                {l.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <h1 className="text-2xl font-bold tracking-tight">{t("auth.welcome")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("auth.subtitle")}</p>

        {configured ? (
          <>
            <Button variant="outline" className="mt-6 w-full" onClick={google}>
              <svg viewBox="0 0 24 24" className="size-4" aria-hidden><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z"/></svg>
              {t("auth.google")}
            </Button>
            <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              {t("auth.or")}
              <span className="h-px flex-1 bg-border" />
            </div>
            <form onSubmit={submit} className="space-y-3">
              <Field label={t("auth.email")}>
                <Input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Field label={t("auth.password")}>
                <Input type="password" required minLength={8} autoComplete={isSignUp ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
              {msg && <p className={`text-sm ${msg.kind === "error" ? "text-red-500" : "text-emerald-600"}`} role="status">{msg.text}</p>}
              <Button type="submit" className="w-full" disabled={busy}>
                {busy && <Loader2 className="animate-spin" />}
                {isSignUp ? t("auth.signUp") : t("auth.signIn")}
              </Button>
            </form>
            <p className="mt-3 text-center text-sm text-muted-foreground">
              {isSignUp ? t("auth.haveAccount") : t("auth.noAccount")}{" "}
              <button className="font-medium text-primary" onClick={() => setIsSignUp(!isSignUp)}>
                {isSignUp ? t("auth.signIn") : t("auth.signUp")}
              </button>
            </p>
          </>
        ) : (
          <p className="mt-6 rounded-2xl bg-muted p-4 text-sm text-muted-foreground">{t("auth.notConfigured")}</p>
        )}

        <div className="mt-6 border-t border-border pt-5">
          <Button variant="secondary" className="w-full" onClick={() => void enterLocal()}>
            {t("auth.local")}
          </Button>
          <p className="mt-2 text-center text-xs text-muted-foreground">{t("auth.localHint")}</p>
        </div>
      </motion.div>
    </div>
  );
}
