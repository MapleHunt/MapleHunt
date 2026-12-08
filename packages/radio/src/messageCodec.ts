/**
 * Quick party messages ("Deer down", "Need help", …) on the private party channel.
 *
 *   byte 0       format (2; positions use 1)
 *   byte 1       message code (QUICK_MESSAGES index + 1)
 *   bytes 2–5    sent time, uint32 seconds since epoch
 *   bytes 6–7    sequence number, uint16
 *
 * 8 bytes. Only fixed messages are sent, so they fit easily and need no typing in the field.
 */

export const MESSAGE_FORMAT = 2;
export const MESSAGE_PAYLOAD_BYTES = 8;

export const QUICK_MESSAGES = ["deer_down", "need_help", "heading_back", "at_truck"] as const;
export type QuickMessage = (typeof QUICK_MESSAGES)[number];

export interface EncodableMessage {
  message: QuickMessage;
  sentAt: number;
  seq: number;
}

export function encodeMessage(m: EncodableMessage): Uint8Array {
  const code = QUICK_MESSAGES.indexOf(m.message);
  if (code < 0) throw new RangeError(`Unknown message: ${m.message}`);
  if (!Number.isInteger(m.seq) || m.seq < 0 || m.seq > 0xffff) throw new RangeError(`Invalid seq: ${m.seq}`);
  const buf = new Uint8Array(MESSAGE_PAYLOAD_BYTES);
  const view = new DataView(buf.buffer);
  view.setUint8(0, MESSAGE_FORMAT);
  view.setUint8(1, code + 1);
  view.setUint32(2, Math.floor(m.sentAt / 1000));
  view.setUint16(6, m.seq);
  return buf;
}

export function decodeMessage(bytes: Uint8Array): EncodableMessage {
  if (bytes.length !== MESSAGE_PAYLOAD_BYTES) throw new RangeError(`Expected ${MESSAGE_PAYLOAD_BYTES} bytes, got ${bytes.length}`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint8(0) !== MESSAGE_FORMAT) throw new RangeError(`Not a message (format ${view.getUint8(0)})`);
  const message = QUICK_MESSAGES[view.getUint8(1) - 1];
  if (!message) throw new RangeError(`Unknown message code ${view.getUint8(1)}`);
  return { message, sentAt: view.getUint32(2) * 1000, seq: view.getUint16(6) };
}
