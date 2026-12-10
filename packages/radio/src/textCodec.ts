/**
 * Free-text party messages ("Meet at the oak stand") on the private party channel.
 *
 *   byte 0       format (3; positions use 1, quick messages 2)
 *   bytes 1–4    sent time, uint32 seconds since epoch
 *   bytes 5–6    sequence number, uint16
 *   bytes 7–     the text, UTF-8, 1–TEXT_MAX_BYTES bytes
 *
 * Receivers tell the kinds apart by byte 0, since a short text can be the same
 * length as a quick message. The cap keeps a message inside one LoRa packet
 * (Meshtastic allows about 233 payload bytes).
 */

export const TEXT_FORMAT = 3;
export const TEXT_HEADER_BYTES = 7;
export const TEXT_MAX_BYTES = 200;

export interface EncodableText {
  text: string;
  sentAt: number;
  seq: number;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

/** UTF-8 size of a message, so the UI can show what's left. */
export function textBytes(text: string): number {
  return encoder.encode(text.trim()).length;
}

export function encodeText(m: EncodableText): Uint8Array {
  const body = encoder.encode(m.text.trim());
  if (body.length === 0) throw new RangeError("Message is empty");
  if (body.length > TEXT_MAX_BYTES) throw new RangeError(`Message is too long (${body.length} of ${TEXT_MAX_BYTES} bytes)`);
  if (!Number.isInteger(m.seq) || m.seq < 0 || m.seq > 0xffff) throw new RangeError(`Invalid seq: ${m.seq}`);
  const buf = new Uint8Array(TEXT_HEADER_BYTES + body.length);
  const view = new DataView(buf.buffer);
  view.setUint8(0, TEXT_FORMAT);
  view.setUint32(1, Math.floor(m.sentAt / 1000));
  view.setUint16(5, m.seq);
  buf.set(body, TEXT_HEADER_BYTES);
  return buf;
}

export function isTextPayload(bytes: Uint8Array): boolean {
  return bytes.length > TEXT_HEADER_BYTES && bytes[0] === TEXT_FORMAT;
}

export function decodeText(bytes: Uint8Array): EncodableText {
  if (!isTextPayload(bytes)) throw new RangeError("Not a text message");
  if (bytes.length > TEXT_HEADER_BYTES + TEXT_MAX_BYTES) throw new RangeError("Text message too long");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = decoder.decode(bytes.subarray(TEXT_HEADER_BYTES));
  return { text, sentAt: view.getUint32(1) * 1000, seq: view.getUint16(5) };
}
