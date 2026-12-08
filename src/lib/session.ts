"use client";
import { getSupabase } from "@/lib/supabase/client";
import { getDB } from "@/lib/db/db";
import { LOCAL_USER, setCurrentUser } from "@/lib/db/repo";
import { SyncEngine, adoptLocalData, pushOutbox } from "@/lib/sync/engine";
import { usePrefs, useSession } from "@/lib/stores";
import { ensureBootstrap } from "@/features/core/services";
import { SYNC_TABLES } from "@/lib/types";

let engine: SyncEngine | null = null;
let started = false;

export function getEngine() {
  return engine;
}

async function enterCloud(userId: string, email: string | null) {
  const db = getDB();
  const owner = (await db.meta.get("owner"))?.value;
  if (owner !== userId) await adoptLocalData(userId);
  setCurrentUser(userId);
  await ensureBootstrap(usePrefs.getState().locale);
  engine?.stop();
  const sb = getSupabase()!;
  engine = new SyncEngine(sb, userId);
  engine.onStatus((s, detail) => useSession.getState().set({ syncStatus: s, syncDetail: detail }));
  useSession.getState().set({ mode: "cloud", userId, email });
  engine.start();
}

export async function enterLocal() {
  setCurrentUser(LOCAL_USER);
  await ensureBootstrap(usePrefs.getState().locale);
  usePrefs.getState().setLocalModeChosen(true);
  useSession.getState().set({ mode: "local", userId: LOCAL_USER, email: null, syncStatus: "local" });
}

/** Called once by the root provider. */
export async function initSession() {
  if (started) return;
  started = true;
  const sb = getSupabase();
  if (sb) {
    const { data } = await sb.auth.getSession();
    sb.auth.onAuthStateChange((event, session) => {
      const cur = useSession.getState();
      if (session && (event === "SIGNED_IN" || event === "INITIAL_SESSION") && cur.userId !== session.user.id) {
        void enterCloud(session.user.id, session.user.email ?? null);
      }
      if (event === "SIGNED_OUT" && cur.mode === "cloud") {
        useSession.getState().set({ mode: "signed-out", userId: null, email: null, syncStatus: "local" });
      }
    });
    if (data.session) return enterCloud(data.session.user.id, data.session.user.email ?? null);
  }
  if (usePrefs.getState().localModeChosen) return enterLocal();
  useSession.getState().set({ mode: "signed-out", userId: null });
}

/** Push what is left, then sign out and wipe this device's copy (the account keeps everything). */
export async function signOut() {
  const sb = getSupabase();
  const mode = useSession.getState().mode;
  if (mode === "cloud" && sb) {
    try {
      await pushOutbox(sb);
    } catch {
      // offline: keep the local copy so nothing is lost
      engine?.stop();
      engine = null;
      await sb.auth.signOut({ scope: "local" });
      useSession.getState().set({ mode: "signed-out", userId: null, email: null });
      return;
    }
    engine?.stop();
    engine = null;
    await sb.auth.signOut();
    const db = getDB();
    await Promise.all([...SYNC_TABLES.map((t) => db.table(t).clear()), db.outbox.clear(), db.meta.clear()]);
  }
  usePrefs.getState().setLocalModeChosen(false);
  useSession.getState().set({ mode: "signed-out", userId: null, email: null });
}
