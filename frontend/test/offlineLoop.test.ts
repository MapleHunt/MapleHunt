// T26: the core demo loop end to end, with no signal until the last step:
// offline land check → join party by QR → positions over (mock) LoRa + 5 km alert
// → quick message → log a harvest offline → sync once back online.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkPosition } from "@maplehunt/geo";
import type { LandArea, WmuArea } from "@maplehunt/geo";
import { MockMesh } from "@maplehunt/radio";
import type { ReceivedMessage } from "@maplehunt/radio";
import { db } from "../src/data/db";
import { joinParty } from "../src/data/party";
import { PartyWatch } from "../src/data/partyRange";
import { adoptInviteKey, getPartyKey, inviteLink, newPartyKey, parseInvite, pendingJoin } from "../src/data/partyKey";
import { saveRecord, toPointText } from "../src/data/records";
import { syncNow } from "../src/data/sync";

const server = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("../src/lib/supabase", () => ({
  supabase: {
    rpc: (name: string, args: unknown) => server.rpc(name, args),
    auth: { getSession: async () => ({ data: { session: { user: { id: "u-arsh" } } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
  },
  requireSupabase: () => ({ rpc: (name: string, args: unknown) => server.rpc(name, args) }),
}));

function setOnline(value: boolean) {
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => value });
}

const CAMP = { lat: 43.345, lon: -80.055 };
const KM_PER_DEG_LAT = (Math.PI / 180) * 6371.0088;
const north = (km: number) => ({ lat: CAMP.lat + km / KM_PER_DEG_LAT, lon: CAMP.lon });
const square = (half: number) => ({
  type: "Polygon" as const,
  coordinates: [
    [
      [CAMP.lon - half, CAMP.lat - half],
      [CAMP.lon + half, CAMP.lat - half],
      [CAMP.lon + half, CAMP.lat + half],
      [CAMP.lon - half, CAMP.lat + half],
      [CAMP.lon - half, CAMP.lat - half],
    ],
  ],
});
const wmus: WmuArea[] = [{ wmuCode: "87D", geometry: square(0.5) }];
const lands: LandArea[] = [{ id: 1, category: "crown", huntingStatus: "open", name: "Camp Crown block", geometry: square(0.02) }];

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  server.rpc.mockReset();
  setOnline(false);
});

afterEach(() => setOnline(true));

describe("offline demo loop (T26)", () => {
  it("works with no signal and syncs later", async () => {
    // 1. Offline map check at camp.
    const here = checkPosition(CAMP, wmus, lands);
    expect(here.wmuCode).toBe("87D");
    expect(here.land.status).toBe("crown");

    // 2. Tag holder shows the invite QR; Arshdeep scans it with no signal.
    const key = newPartyKey();
    const invite = parseInvite(inviteLink("MH-DEMO87", key, "!0000a001"));
    expect(invite).toEqual({ code: "MH-DEMO87", key, tagNode: "!0000a001" });
    expect(await joinParty(invite!.code, invite!.key, invite!.tagNode)).toBe("queued");
    expect(await pendingJoin()).toBe("MH-DEMO87");
    await adoptInviteKey("MH-DEMO87", "party-1");
    expect(await getPartyKey("party-1")).toBe(key);

    // 3. Positions over the radios; every phone runs its own 5 km check.
    const mesh = new MockMesh();
    const ids = ["!0000a001", "!0000a002", "!0000a003"] as const; // abhi (tag), pavi, arsh
    mesh.setLink(ids[0], ids[2], false); // arsh only reaches the tag holder through pavi's radio
    const roster = [
      { nodeId: ids[0], name: "Abhishek", isYou: false },
      { nodeId: ids[1], name: "Paviter", isYou: false },
      { nodeId: ids[2], name: "Arshdeep", isYou: false },
    ];
    let now = Date.UTC(2026, 11, 5, 15, 0, 0);
    const phones = ids.map((id) => {
      const radio = mesh.addRadio(id);
      const watch = new PartyWatch(ids[0], id, roster.map((r) => ({ ...r, isYou: r.nodeId === id })), 30_000);
      const alerts: string[] = [];
      const messages: ReceivedMessage[] = [];
      radio.onPosition(({ packet }) => alerts.push(...watch.heard(packet.nodeId, packet, now).map((a) => a.event.type)));
      radio.onMessage((m) => messages.push(m));
      return { id, radio, watch, alerts, messages };
    });
    await Promise.all(phones.map((p) => p.radio.connect()));
    const report = async (i: number, at: { lat: number; lon: number }) => {
      const phone = phones[i]!;
      phone.alerts.push(...phone.watch.heard(phone.id, at, now).map((a) => a.event.type));
      await phone.radio.sendPosition({ ...at, fixAt: now });
    };

    await report(0, CAMP);
    await report(1, north(1));
    await report(2, north(2));
    expect(phones.flatMap((p) => p.alerts)).toEqual([]);

    now += 30_000;
    await report(2, north(5.3));
    for (const p of phones) expect(p.alerts).toContain("too_far");

    // 4. Quick message relayed to the tag holder.
    await phones[2]!.radio.sendMessage("heading_back");
    expect(phones[0]!.messages.map((m) => m.message)).toEqual(["heading_back"]);

    // 5. Harvest logged offline: stays on the phone and in the outbox.
    const harvest = await saveRecord("harvest_records", {
      hunt_day_id: null,
      species: "deer",
      sex: "male",
      age_class: "adult",
      method: "gun",
      harvested_at: new Date(now).toISOString(),
      location: toPointText(CAMP),
      wmu_code: here.wmuCode,
      tag_number: null,
      photo_path: null,
    });
    await syncNow();
    expect(server.rpc).not.toHaveBeenCalled();
    expect(await db.outbox.count()).toBe(1);

    // 6. Back in signal: the harvest goes up and the outbox empties.
    setOnline(true);
    server.rpc.mockImplementation(async (name: string) =>
      name === "sync_push"
        ? { data: { applied: { hunt_days: [], harvest_records: [harvest.id], observations: [] } }, error: null }
        : { data: { hunt_days: [], harvest_records: [], observations: [], next_since: new Date(now).toISOString() }, error: null },
    );
    await syncNow();
    expect(server.rpc).toHaveBeenCalledWith("sync_push", expect.objectContaining({ payload: expect.objectContaining({ harvest_records: [harvest] }) }));
    expect(await db.outbox.count()).toBe(0);
  });
});
