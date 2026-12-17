import { Types } from "mongoose";

export function reportFilters(params: URLSearchParams) {
  const fromValue = params.get("from");
  const toValue = params.get("to");
  const from = fromValue ? new Date(fromValue) : undefined;
  const to = toValue ? new Date(toValue) : undefined;
  if ((fromValue && Number.isNaN(from!.getTime())) || (toValue && Number.isNaN(to!.getTime()))) {
    return { error: "Invalid date filter. Use ISO date values." } as const;
  }
  if (from && to && from > to) return { error: "The from date must not be after the to date." } as const;
  if (to) to.setHours(23, 59, 59, 999);
  const date: { $gte?: Date; $lte?: Date } = {};
  if (from) date.$gte = from;
  if (to) date.$lte = to;
  const yearValue = params.get("academicYearId");
  if (yearValue && !Types.ObjectId.isValid(yearValue)) return { error: "Invalid academic year identifier." } as const;
  return {
    dateFilter: Object.keys(date).length ? date : undefined,
    academicYearId: yearValue ? new Types.ObjectId(yearValue) : undefined,
  };
}

export function reportAuditMetadata(report: string, filters: Record<string, string | null>) {
  return Object.fromEntries(Object.entries({ report, ...filters }).map(([key, value]) => [key, value ?? ""]));
}
