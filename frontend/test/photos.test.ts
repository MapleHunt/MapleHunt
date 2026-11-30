import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MapleHuntDb } from "../src/data/db";
import { photoPath, uploadPendingPhotos } from "../src/data/photos";
import { saveRecord } from "../src/data/records";

vi.mock("../src/data/sync", () => ({ requestSync: vi.fn() }));

let db: MapleHuntDb;
let dbCount = 0;

beforeEach(() => {
  db = new MapleHuntDb(`photos-test-${dbCount++}`);
});

afterEach(async () => {
  await db.delete();
});

const USER = "4f1c1d2e-0000-4000-8000-000000000001";

const harvest = {
  hunt_day_id: null,
  species: "deer" as const,
  sex: "male" as const,
  age_class: "adult" as const,
  method: "gun" as const,
  harvested_at: "2026-12-01T15:30:00.000Z",
  location: "SRID=4326;POINT(-79.42 44.62)",
  wmu_code: "87D",
  tag_number: null,
  photo_path: null,
};

const jpeg = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" });

describe("photoPath", () => {
  it("files the photo under the user's folder", () => {
    expect(photoPath(USER, "h1", jpeg())).toBe(`${USER}/h1.jpg`);
    expect(photoPath(USER, "h1", new Blob([], { type: "image/png" }))).toBe(`${USER}/h1.png`);
  });
});

describe("uploadPendingPhotos", () => {
  it("uploads a queued harvest's photo and sends the path with the queued push", async () => {
    const saved = await saveRecord("harvest_records", harvest, db);
    await db.photos.put({ id: saved.id, blob: jpeg() });
    const upload = vi.fn(async () => {});

    expect(await uploadPendingPhotos(USER, upload, db)).toBe(1);
    expect(upload).toHaveBeenCalledWith(`${USER}/${saved.id}.jpg`, expect.anything());
    const row = await db.harvest_records.get(saved.id);
    expect(row?.photo_path).toBe(`${USER}/${saved.id}.jpg`);
    expect(row?.updated_at).toBe(saved.updated_at);
    expect(await db.outbox.count()).toBe(1);
  });

  it("queues an already-synced harvest again once its photo is up", async () => {
    const saved = await saveRecord("harvest_records", harvest, db);
    await db.outbox.clear();
    await db.photos.put({ id: saved.id, blob: jpeg() });

    await uploadPendingPhotos(USER, async () => {}, db);
    const row = await db.harvest_records.get(saved.id);
    expect(row!.updated_at > saved.updated_at).toBe(true);
    expect(await db.outbox.get(["harvest_records", saved.id])).toMatchObject({ updated_at: row!.updated_at });
  });

  it("keeps the photo waiting when the upload fails", async () => {
    const saved = await saveRecord("harvest_records", harvest, db);
    await db.photos.put({ id: saved.id, blob: jpeg() });

    expect(await uploadPendingPhotos(USER, async () => Promise.reject(new Error("no bucket")), db)).toBe(0);
    expect((await db.harvest_records.get(saved.id))?.photo_path).toBeNull();
  });

  it("skips harvests with no photo or one already uploaded", async () => {
    await saveRecord("harvest_records", harvest, db);
    const done = await saveRecord("harvest_records", { ...harvest, photo_path: `${USER}/x.jpg` }, db);
    await db.photos.put({ id: done.id, blob: jpeg() });
    const upload = vi.fn(async () => {});
    expect(await uploadPendingPhotos(USER, upload, db)).toBe(0);
    expect(upload).not.toHaveBeenCalled();
  });
});
