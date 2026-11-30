import { afterEach, describe, expect, it, vi } from "vitest";
import type { Session } from "@supabase/supabase-js";
import { accountLine, continueAsGuest, nextUser } from "../src/data/auth";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("guest sign-in", () => {
  it("marks a Supabase guest account", () => {
    const anon = { user: { id: "g1", email: undefined, is_anonymous: true, user_metadata: { display_name: "Sam" } } } as unknown as Session;
    expect(nextUser(null, "SIGNED_IN", anon)).toEqual({ id: "g1", email: "", name: "Sam", guest: true });
  });

  it("keeps a guest on this phone when there's no signal", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    expect(await continueAsGuest("  ")).toBe("local");
    const saved = JSON.parse(localStorage.getItem("maplehunt.user")!);
    expect(saved).toMatchObject({ name: "Guest", guest: true, localOnly: true });
  });

  it("says where the account lives", () => {
    expect(accountLine({ id: "1", email: "", name: "G", guest: true, localOnly: true })).toBe("Guest · saved on this phone only");
    expect(accountLine({ id: "1", email: "", name: "G", guest: true })).toBe("Guest account");
    expect(accountLine({ id: "1", email: "a@b.ca", name: "A" })).toBe("a@b.ca");
  });
});
