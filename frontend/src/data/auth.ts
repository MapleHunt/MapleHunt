import { useSyncExternalStore } from "react";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { requireSupabase, supabase } from "../lib/supabase";
import { clearLocalData } from "./db";

// Once signed in, the app stays signed in offline even after the access token
// expires. Only Sign out (or the server
// rejecting the refresh token) logs out. Signing out also wipes this phone's
// local records, so the next person can't see or sync them.

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  /** Signed in as a guest (no email). */
  guest?: boolean;
  /** A guest kept only on this phone, because there was no signal or Supabase has guest sign-in switched off. */
  localOnly?: boolean;
}

const STORAGE_KEY = "maplehunt.user";

function toUser(session: Session): AuthUser {
  // Email sign-up stores display_name; Google provides full_name / name.
  const meta = session.user.user_metadata as { display_name?: string; full_name?: string; name?: string } | undefined;
  const email = session.user.email ?? "";
  const name = meta?.display_name || meta?.full_name || meta?.name || email.split("@")[0] || "Hunter";
  return { id: session.user.id, email, name, ...(session.user.is_anonymous ? { guest: true } : {}) };
}

export function nextUser(current: AuthUser | null, event: AuthChangeEvent, session: Session | null): AuthUser | null {
  if (session) return toUser(session);
  if (event === "SIGNED_OUT") return null;
  return current;
}

function loadUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

let user = loadUser();
const listeners = new Set<() => void>();

function setUser(next: AuthUser | null) {
  if (next?.id === user?.id && next?.email === user?.email && next?.name === user?.name) return;
  // A phone-only guest who signs in keeps what they logged, so it syncs to the new account.
  const switched = user && next && user.id !== next.id && !user.localOnly;
  user = next;
  if (next) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  else localStorage.removeItem(STORAGE_KEY);
  if (!next || switched) void clearLocalData();
  listeners.forEach((l) => l());
}

supabase?.auth.onAuthStateChange((event, session) => setUser(nextUser(user, event, session)));

export function useAuthUser(): AuthUser | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => user,
  );
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const letters = parts.length > 1 ? parts[0]![0]! + parts[parts.length - 1]![0]! : name.slice(0, 2);
  return letters.toUpperCase();
}

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await requireSupabase().auth.signInWithPassword({ email, password });
  if (error) throw error;
}

/**
 * Guest sign-in. Uses a Supabase guest account when it can (parties and sync work);
 * otherwise the guest lives only on this phone: map, checks, harvest log and radio still work.
 */
export async function continueAsGuest(name: string): Promise<"account" | "local"> {
  const displayName = name.trim() || "Guest";
  if (supabase && navigator.onLine) {
    const { error } = await supabase.auth.signInAnonymously({ options: { data: { display_name: displayName } } });
    if (!error) return "account";
  }
  setUser({ id: crypto.randomUUID(), email: "", name: displayName, guest: true, localOnly: true });
  return "local";
}

export function accountLine(u: AuthUser | null): string {
  if (!u) return "";
  if (u.localOnly) return "Guest · only on this phone";
  if (u.guest) return "Guest account";
  return u.email;
}

/** True when Google sign-in is switched on in Supabase (Authentication → Providers). */
export async function googleEnabled(): Promise<boolean> {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (!url || !key) return false;
  try {
    const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
    const settings = (await res.json()) as { external?: { google?: boolean } };
    return settings.external?.google === true;
  } catch {
    return false;
  }
}

/** Sends the browser to Google, then back to this page signed in. */
export async function signInWithGoogle(): Promise<void> {
  const { error } = await requireSupabase().auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${location.origin}${location.pathname}`, queryParams: { prompt: "select_account" } },
  });
  if (error) throw error;
}

/** Returns false when the project needs the user to confirm their email first. */
export async function signUp(name: string, email: string, password: string): Promise<boolean> {
  const { data, error } = await requireSupabase().auth.signUp({
    email,
    password,
    options: { data: { display_name: name.trim() }, emailRedirectTo: location.origin },
  });
  if (error) throw error;
  return data.session !== null;
}

/** Renames you on this phone, your account and the name your party sees. */
export async function updateDisplayName(name: string): Promise<void> {
  const clean = name.trim().slice(0, 40);
  if (!clean || !user) return;
  if (supabase && !user.localOnly) {
    const { error } = await supabase.auth.updateUser({ data: { display_name: clean } });
    if (error) throw error;
    await supabase.from("profiles").update({ display_name: clean }).eq("id", user.id);
  }
  setUser({ ...user, name: clean });
}

export async function signOut(): Promise<void> {
  await supabase?.auth.signOut({ scope: "local" });
  localStorage.removeItem("maplehunt.party");
  localStorage.removeItem("maplehunt.activeHunt");
  setUser(null);
  await clearLocalData();
}
