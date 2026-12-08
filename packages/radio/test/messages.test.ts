import { describe, expect, it } from "vitest";
import { MESSAGE_PAYLOAD_BYTES, QUICK_MESSAGES, decodeMessage, encodeMessage } from "../src/messageCodec";
import { MeshtasticRadio, PRIVATE_APP_PORT, type MeshLink, type MeshPacketIn } from "../src/MeshtasticRadio";
import { MockMesh } from "../src/MockRadio";
import { encodePosition } from "../src/positionCodec";
import type { ReceivedMessage, ReceivedPosition } from "../src/RadioService";

const AT = Date.UTC(2026, 11, 5, 15, 30, 0);

describe("message codec", () => {
  it("round-trips every quick message in 8 bytes", () => {
    QUICK_MESSAGES.forEach((message, seq) => {
      const bytes = encodeMessage({ message, sentAt: AT, seq });
      expect(bytes).toHaveLength(MESSAGE_PAYLOAD_BYTES);
      expect(decodeMessage(bytes)).toEqual({ message, sentAt: AT, seq });
    });
  });

  it("refuses positions and unknown codes", () => {
    expect(() => decodeMessage(encodePosition({ lat: 45, lon: -78, fixAt: AT, seq: 1 }))).toThrow();
    expect(() => decodeMessage(Uint8Array.of(2, 99, 0, 0, 0, 0, 0, 0))).toThrow("Unknown message code");
  });
});

describe("quick messages on the mock mesh", () => {
  it("reach every party radio once, including through a relay", async () => {
    const mesh = new MockMesh({ now: () => AT });
    const [abhi, pavi, arsh] = ["abhi", "pavi", "arsh"].map((id) => mesh.addRadio(id)) as [ReturnType<MockMesh["addRadio"]>, ReturnType<MockMesh["addRadio"]>, ReturnType<MockMesh["addRadio"]>];
    mesh.setLink("abhi", "arsh", false);
    await Promise.all([abhi.connect(), pavi.connect(), arsh.connect()]);
    const heard: ReceivedMessage[] = [];
    abhi.onMessage((m) => heard.push(m));
    const positions: ReceivedPosition[] = [];
    abhi.onPosition((p) => positions.push(p));

    await arsh.sendMessage("deer_down");

    expect(heard).toEqual([{ nodeId: "arsh", message: "deer_down", sentAt: AT, receivedAt: AT, hops: 2 }]);
    expect(positions).toHaveLength(0);
  });
});

describe("quick messages on a real radio link", () => {
  it("sends on the party channel and hears messages from others", async () => {
    const sent: Uint8Array[] = [];
    let listener: ((p: MeshPacketIn) => void) | null = null;
    const link: MeshLink = {
      nodeNum: 1,
      send: async (payload) => void sent.push(payload),
      onPacket: (l) => ((listener = l), () => {}),
      onDrop: () => () => {},
      close: async () => {},
    };
    const radio = new MeshtasticRadio(async () => link, { now: () => AT });
    const heard: ReceivedMessage[] = [];
    radio.onMessage((m) => heard.push(m));
    await radio.connect();

    await radio.sendMessage("need_help");
    expect(decodeMessage(sent[0]!).message).toBe("need_help");

    const payload = encodeMessage({ message: "at_truck", sentAt: AT, seq: 4 });
    listener!({ from: 0xbeef, channel: 0, portnum: PRIVATE_APP_PORT, payload });
    listener!({ from: 0xbeef, channel: 0, portnum: PRIVATE_APP_PORT, payload });
    expect(heard).toEqual([{ nodeId: "!0000beef", message: "at_truck", sentAt: AT, receivedAt: AT, hops: 1 }]);
  });
});
