import { describe, expect, it } from "vitest";
import { MockMesh } from "../src/MockRadio";
import { MeshtasticRadio, PRIVATE_APP_PORT } from "../src/MeshtasticRadio";
import type { MeshLink, MeshPacketIn } from "../src/MeshtasticRadio";
import { encodeMessage } from "../src/messageCodec";
import type { ReceivedMessage, ReceivedText } from "../src/RadioService";
import { TEXT_MAX_BYTES, decodeText, encodeText, isTextPayload, textBytes } from "../src/textCodec";

describe("text message codec", () => {
  it("round-trips text, time and seq", () => {
    const bytes = encodeText({ text: "  Meet at the oak stand 🦌 ", sentAt: 1_700_000_123_456, seq: 42 });
    expect(isTextPayload(bytes)).toBe(true);
    expect(decodeText(bytes)).toEqual({ text: "Meet at the oak stand 🦌", sentAt: 1_700_000_123_000, seq: 42 });
  });

  it("rejects empty and too-long messages", () => {
    expect(() => encodeText({ text: "   ", sentAt: 0, seq: 0 })).toThrow("empty");
    expect(() => encodeText({ text: "a".repeat(TEXT_MAX_BYTES + 1), sentAt: 0, seq: 0 })).toThrow("too long");
    expect(encodeText({ text: "a".repeat(TEXT_MAX_BYTES), sentAt: 0, seq: 0 }).length).toBe(TEXT_MAX_BYTES + 7);
  });

  it("counts UTF-8 bytes, not characters", () => {
    expect(textBytes("é")).toBe(2);
    expect(textBytes(" hi ")).toBe(2);
  });

  it("is not confused with a quick message of the same length", () => {
    const text = encodeText({ text: "k", sentAt: 0, seq: 0 }); // 8 bytes, like a quick message
    expect(text.length).toBe(8);
    expect(isTextPayload(text)).toBe(true);
    expect(isTextPayload(encodeMessage({ message: "deer_down", sentAt: 0, seq: 0 }))).toBe(false);
  });
});

describe("typed messages over the radio", () => {
  it("reach the rest of the party on the mock mesh, once each", async () => {
    const mesh = new MockMesh();
    const a = mesh.addRadio("!a");
    const b = mesh.addRadio("!b");
    await a.connect();
    await b.connect();
    const texts: ReceivedText[] = [];
    const quick: ReceivedMessage[] = [];
    b.onText((t) => texts.push(t));
    b.onMessage((m) => quick.push(m));

    await a.sendText("k");
    await a.sendText("Heading to the north ridge");

    expect(texts.map((t) => [t.nodeId, t.text])).toEqual([
      ["!a", "k"],
      ["!a", "Heading to the north ridge"],
    ]);
    expect(quick).toEqual([]);
  });

  it("go out and come in through a Meshtastic link", async () => {
    let deliver: (p: MeshPacketIn) => void = () => {};
    const sent: Uint8Array[] = [];
    const link: MeshLink = {
      nodeNum: 1,
      send: async (payload) => void sent.push(payload),
      onPacket: (l) => ((deliver = l), () => {}),
      onDrop: () => () => {},
      close: async () => {},
    };
    const radio = new MeshtasticRadio(async () => link);
    await radio.connect();
    const texts: ReceivedText[] = [];
    radio.onText((t) => texts.push(t));

    await radio.sendText("On my way");
    expect(decodeText(sent[0]!).text).toBe("On my way");

    const payload = encodeText({ text: "Copy that", sentAt: 1_000_000, seq: 7 });
    deliver({ from: 0xabc, channel: 0, portnum: PRIVATE_APP_PORT, payload });
    deliver({ from: 0xabc, channel: 0, portnum: PRIVATE_APP_PORT, payload }); // relayed copy
    expect(texts.map((t) => [t.nodeId, t.text])).toEqual([["!00000abc", "Copy that"]]);
  });

  it("can't be sent without a connected radio", async () => {
    const radio = new MockMesh().addRadio("!c");
    await expect(radio.sendText("hello")).rejects.toThrow("not connected");
  });
});
