import type { HarvestRecord } from "./db";
import { parsePointText } from "./records";

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Your harvests as a spreadsheet, for your own records or the mandatory report. */
export function harvestsCsv(rows: HarvestRecord[]): string {
  const head = ["Date", "Species", "Sex", "Age", "Method", "WMU", "Tag", "Latitude", "Longitude"];
  const lines = rows.map((h) => {
    const p = parsePointText(h.location);
    return [h.harvested_at, h.species, h.sex, h.age_class, h.method, h.wmu_code, h.tag_number, p?.lat.toFixed(5), p?.lon.toFixed(5)].map(cell).join(",");
  });
  return [head.join(","), ...lines].join("\n");
}

/** Shares the file on phones that can (opens the share sheet), otherwise downloads it. */
export async function shareOrDownload(name: string, text: string): Promise<void> {
  const file = new File([text], name, { type: "text/csv" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
