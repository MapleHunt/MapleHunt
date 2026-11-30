import { db } from "./db";
import type { MapleHuntDb } from "./db";
import { nextTimestamp } from "./records";

// Harvest photos stay on the phone (Dexie "photos") until there's signal, then
// go to the private harvest-photos bucket, and the record gets their path.

export const PHOTO_BUCKET = "harvest-photos";

export type PhotoUploader = (path: string, blob: Blob) => Promise<void>;

const EXT: Record<string, string> = { "image/png": "png", "image/webp": "webp", "image/heic": "heic" };

export function photoPath(userId: string, harvestId: string, blob: Blob): string {
  return `${userId}/${harvestId}.${EXT[blob.type] ?? "jpg"}`;
}

/** Uploads every local photo whose harvest has no photo_path yet. Returns how many went up. */
export async function uploadPendingPhotos(userId: string, upload: PhotoUploader, database: MapleHuntDb = db): Promise<number> {
  const waiting = await database.harvest_records.filter((r) => !r.photo_path && !r.deleted_at).toArray();
  let uploaded = 0;
  for (const harvest of waiting) {
    const photo = await database.photos.get(harvest.id);
    if (!photo) continue;
    const path = photoPath(userId, harvest.id, photo.blob);
    try {
      await upload(path, photo.blob);
    } catch {
      continue; // try again next sync; the photo is still on the phone
    }
    await database.transaction("rw", database.harvest_records, database.outbox, async () => {
      const current = await database.harvest_records.get(harvest.id);
      if (!current || current.photo_path) return;
      const queued = await database.outbox.get(["harvest_records", harvest.id]);
      if (queued) {
        // Already waiting to go up: the queued push sends the path with it.
        await database.harvest_records.put({ ...current, photo_path: path });
      } else {
        const updated_at = nextTimestamp(current.updated_at);
        await database.harvest_records.put({ ...current, photo_path: path, updated_at });
        await database.outbox.put({ table: "harvest_records", id: harvest.id, updated_at });
      }
    });
    uploaded++;
  }
  return uploaded;
}
