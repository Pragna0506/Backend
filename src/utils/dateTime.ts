import { env } from "../config/env";

const pad = (n: number) => String(n).padStart(2, "0");

export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

// True only for real calendar dates (rejects 2026-02-30, 2026-13-01 ...)
export const isValidDate = (date: string): boolean => {
  if (!DATE_REGEX.test(date)) return false;
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

// "2026-12-10" + "10:30" in the clinic's timezone -> exact moment (Date, stored in UTC)
export const buildStartAt = (date: string, time: string): Date => {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const [hh, mm] = time.split(":").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1, d, hh, mm) - env.timezoneOffsetMinutes * 60_000);
};

export const isPast = (startAt: Date): boolean => startAt.getTime() <= Date.now();

// Today's date (YYYY-MM-DD) in the clinic's timezone
export const todayString = (): string => {
  const shifted = new Date(Date.now() + env.timezoneOffsetMinutes * 60_000);
  return shifted.toISOString().slice(0, 10);
};

// Every bookable time of the day: e.g. 09:00, 09:30, ... 16:30
export const generateDaySlots = (): string[] => {
  const slots: string[] = [];
  const startMin = env.slotStartHour * 60;
  const endMin = env.slotEndHour * 60;
  for (let t = startMin; t + env.slotDurationMinutes <= endMin; t += env.slotDurationMinutes) {
    slots.push(`${pad(Math.floor(t / 60))}:${pad(t % 60)}`);
  }
  return slots;
};

export const isValidSlotTime = (time: string): boolean => generateDaySlots().includes(time);
