import { describe, expect, it } from "vitest";
import { MeshtasticRadio, PARTY_CHANNEL_NAME, PRIVATE_APP_PORT, pickPartySlot, type MeshLink, type MeshPacketIn, type RadioChannel } from "../src/MeshtasticRadio";
import { encodePosition } from "../src/positionCodec";
import type { ReceivedPosition } from "../src/RadioService";

const KEY = Uint8Array.from({ length: 32 }, (_, i) => i + 1);
const OTHER_KEY = Uint8Array.from({ length: 32 }, () => 7);

const primary: RadioChannel = { index: 0, role: "primary", name: "", psk: Uint8Array.of(1) };
const disabled = (index: number): RadioChannel => ({ index, role: "disabled", name: "", psk: new Uint8Array() });

class ChannelLink implements MeshLink {
  readonly nodeNum = 0xa1b2c3d4;
  sent: number[] = [];
  written: RadioChannel[] = [];
  fail = false;
  private listeners = new Set<(p: MeshPacketIn) => void>();

  constructor(readonly channels: RadioChannel[]) {}

  async send(_payload: Uint8Array, channel: number) {
    this.sent.push(channel);
  }
  async writeChannel(channel: RadioChannel) {
    if (this.fail) throw new Error("no ack");
    this.written.push(channel);
  }
  onPacket(listener: (p: MeshPacketIn) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  onDrop() {
    return () => {};
  }
  async close() {}
  hear(channel: number, seq: number) {
    const payload = encodePosition({ lat: 45, lon: -78, fixAt: 1_700_000_000_000, seq });
    for (const l of this.listeners) l({ from: 0xbeef, channel, portnum: PRIVATE_APP_PORT, payload });
  }
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const fix = { lat: 45, lon: -78, fixAt: 1_700_000_000_000 };

describe("pickPartySlot", () => {
  it("reuses the slot that already has the key", () => {
    const channels = [primary, { index: 2, role: "secondary", name: "x", psk: KEY } as RadioChannel, disabled(1)];
    expect(pickPartySlot(channels, KEY)).toEqual({ index: 2, write: false });
  });

  it("overwrites our own channel from an earlier party before taking a new slot", () => {
    const channels = [primary, disabled(1), { index: 3, role: "secondary", name: PARTY_CHANNEL_NAME, psk: OTHER_KEY } as RadioChannel];
    expect(pickPartySlot(channels, KEY)).toEqual({ index: 3, write: true });
  });

  it("takes the first unused slot, never the primary", () => {
    expect(pickPartySlot([{ ...primary, role: "disabled" }, disabled(1), disabled(2)], KEY)).toEqual({ index: 1, write: true });
  });

  it("gives up when every slot is in use", () => {
    const full = [primary, { index: 1, role: "secondary", name: "family", psk: OTHER_KEY } as RadioChannel];
    expect(pickPartySlot(full, KEY)).toBeNull();
  });
});

describe("MeshtasticRadio party channel", () => {
  it("writes the key to a free slot and then sends on it", async () => {
    const link = new ChannelLink([primary, disabled(1)]);
    const radio = new MeshtasticRadio(async () => link);
    const states: string[] = [];
    radio.onPartyChannelChange((s) => states.push(s));
    await radio.setPartyKey(KEY);
    await radio.connect();
    await flush();

    expect(link.written).toEqual([{ index: 1, role: "secondary", name: PARTY_CHANNEL_NAME, psk: KEY }]);
    expect(states).toEqual(["setting_up", "private"]);
    await radio.sendPosition(fix);
    expect(link.sent).toEqual([1]);
  });

  it("uses a channel the radio already has without writing it again", async () => {
    const link = new ChannelLink([primary, { index: 1, role: "secondary", name: PARTY_CHANNEL_NAME, psk: KEY }]);
    const radio = new MeshtasticRadio(async () => link);
    await radio.connect();
    await radio.setPartyKey(KEY);
    expect(link.written).toEqual([]);
    expect(radio.getPartyChannel()).toBe("private");
  });

  it("stays on the default channel if the radio won't take the key", async () => {
    const link = new ChannelLink([primary, disabled(1)]);
    link.fail = true;
    const errors: unknown[] = [];
    const radio = new MeshtasticRadio(async () => link, { onError: (e) => errors.push(e) });
    await radio.connect();
    await radio.setPartyKey(KEY);
    expect(radio.getPartyChannel()).toBe("default");
    expect(errors).toHaveLength(1);
    await radio.sendPosition(fix);
    expect(link.sent).toEqual([0]);
  });

  it("hears the party channel and the default channel, but no other", async () => {
    const link = new ChannelLink([primary, disabled(1), disabled(2)]);
    const radio = new MeshtasticRadio(async () => link);
    const heard: ReceivedPosition[] = [];
    radio.onPosition((p) => heard.push(p));
    await radio.connect();
    await radio.setPartyKey(KEY);
    link.hear(1, 1);
    link.hear(0, 2);
    link.hear(2, 3);
    expect(heard.map((h) => h.packet.seq)).toEqual([1, 2]);
  });

  it("drops back to the default channel when the key is cleared", async () => {
    const link = new ChannelLink([primary, disabled(1)]);
    const radio = new MeshtasticRadio(async () => link);
    await radio.connect();
    await radio.setPartyKey(KEY);
    await radio.setPartyKey(null);
    expect(radio.getPartyChannel()).toBe("default");
  });
});
