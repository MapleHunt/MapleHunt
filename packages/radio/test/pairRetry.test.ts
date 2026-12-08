import { describe, expect, it, vi } from "vitest";
import { MeshtasticRadio, isPairingCancelled, type MeshLink, type Timers } from "../src/MeshtasticRadio";

class Link implements MeshLink {
  readonly nodeNum = 0xa1b2c3d4;
  drops = new Set<() => void>();
  async send() {}
  onPacket() {
    return () => {};
  }
  onDrop(l: () => void) {
    this.drops.add(l);
    return () => this.drops.delete(l);
  }
  async close() {}
}

class Timers2 implements Timers {
  pending: Array<{ fn: () => void; ms: number }> = [];
  setTimeout(fn: () => void, ms: number) {
    const t = { fn, ms };
    this.pending.push(t);
    return t;
  }
  clearTimeout(h: unknown) {
    this.pending = this.pending.filter((t) => t !== h);
  }
}

const flush = () => new Promise((r) => setTimeout(r, 0));

async function runTimers(timers: Timers2, until: () => boolean) {
  for (let i = 0; i < 10 && !until(); i++) {
    await flush();
    timers.pending.shift()?.fn();
    await flush();
  }
}

describe("first pairing", () => {
  it("tries the picked radio again when the first Bluetooth connection fails", async () => {
    const timers = new Timers2();
    let calls = 0;
    const open = vi.fn(async (_reconnect: boolean) => {
      if (calls++ < 2) throw new Error("GATT Server is disconnected");
      return new Link();
    });
    const radio = new MeshtasticRadio(open, { timers, pairRetryDelaysMs: [1_000, 2_500] });
    const connecting = radio.connect();
    await runTimers(timers, () => radio.getConnection() === "connected");
    await connecting;

    expect(radio.getConnection()).toBe("connected");
    expect(open.mock.calls.map((c) => c[0])).toEqual([false, true, true]);
  });

  it("gives up after the extra tries with the last error", async () => {
    const timers = new Timers2();
    const radio = new MeshtasticRadio(async () => Promise.reject(new Error("GATT operation failed")), { timers, pairRetryDelaysMs: [1_000] });
    const connecting = radio.connect().catch((e: Error) => e.message);
    await runTimers(timers, () => radio.getConnection() === "disconnected");
    expect(await connecting).toBe("GATT operation failed");
    expect(radio.getConnection()).toBe("disconnected");
  });

  it("doesn't retry when the user closes the chooser", async () => {
    const open = vi.fn(async () => Promise.reject(Object.assign(new Error("User cancelled the requestDevice() chooser."), { name: "NotFoundError" })));
    const radio = new MeshtasticRadio(open, { timers: new Timers2() });
    await expect(radio.connect()).rejects.toThrow("cancelled");
    expect(open).toHaveBeenCalledOnce();
  });
});

describe("reconnectNow", () => {
  it("skips the wait when the screen comes back", async () => {
    const timers = new Timers2();
    const links: Link[] = [];
    const radio = new MeshtasticRadio(async () => {
      const l = new Link();
      links.push(l);
      return l;
    }, { timers });
    await radio.connect();
    links[0]!.drops.forEach((d) => d());
    expect(timers.pending).toHaveLength(1);

    radio.reconnectNow();
    await flush();
    expect(timers.pending).toHaveLength(0);
    expect(radio.getConnection()).toBe("connected");
  });
});

describe("isPairingCancelled", () => {
  it("knows a cancelled chooser from a failed connection", () => {
    expect(isPairingCancelled({ name: "NotFoundError", message: "" })).toBe(true);
    expect(isPairingCancelled(new Error("No radio picked yet"))).toBe(true);
    expect(isPairingCancelled(new Error("GATT Server is disconnected"))).toBe(false);
  });
});
