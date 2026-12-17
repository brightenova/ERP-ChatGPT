import "server-only";
import Counter from "@/models/Counter";

export async function nextNumber(prefix: "STU" | "ADM" | "INV" | "RCT" | "EMP" | "NOT" | "CRT" | "HST", year = new Date().getFullYear()) {
  const key = `${prefix}:${year}`;
  const counter = await Counter.findOneAndUpdate(
    { key },
    { $inc: { sequence: 1 }, $setOnInsert: { key } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  ).lean();
  if (!counter) throw new Error("NUMBER_ALLOCATION_FAILED");
  return `${prefix}-${year}-${String(counter.sequence).padStart(5, "0")}`;
}
