import type { Request, Response } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { Appointment, ACTIVE_STATUSES, STATUSES } from "../models/appointment.model";
import { AppError } from "../utils/AppError";
import { env } from "../config/env";
import {
  buildStartAt,
  generateDaySlots,
  isPast,
  isValidDate,
  isValidSlotTime,
  TIME_REGEX,
  todayString,
} from "../utils/dateTime";

/* ---------- validation schemas ---------- */

const dateField = z
  .string()
  .trim()
  .refine(isValidDate, "Date must be a real date in YYYY-MM-DD format (e.g. 2026-12-25)");

const timeField = z
  .string()
  .trim()
  .regex(TIME_REGEX, "Time must be in 24-hour HH:mm format (e.g. 14:30)");

export const createSchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(100),
  notes: z.string().trim().max(500).optional(),
  date: dateField,
  time: timeField,
});

export const updateSchema = z
  .object({
    title: z.string().trim().min(2, "Title must be at least 2 characters").max(100).optional(),
    notes: z.string().trim().max(500).optional(),
    date: dateField.optional(),
    time: timeField.optional(),
  })
  .refine((body) => Object.keys(body).length > 0, "Send at least one field to update");

/* ---------- helpers ---------- */

// Checks the slot is on the clinic grid and not in the past; returns the exact start moment
const checkSlot = (date: string, time: string): Date => {
  if (!isValidSlotTime(time)) {
    throw new AppError(
      `Invalid slot time. Slots run every ${env.slotDurationMinutes} minutes from ` +
        `${String(env.slotStartHour).padStart(2, "0")}:00 to ${String(env.slotEndHour).padStart(2, "0")}:00`,
      400
    );
  }
  const startAt = buildStartAt(date, time);
  if (isPast(startAt)) throw new AppError("Cannot book an appointment in the past", 400);
  return startAt;
};

// Appointments whose time has passed become "Completed" (and stop holding the slot)
const completePastAppointments = async (userId: string) => {
  await Appointment.updateMany(
    { user: userId, isActive: true, startAt: { $lte: new Date() } },
    { $set: { status: "Completed", isActive: false } }
  );
};

// Loads an appointment and makes sure it belongs to the logged-in user
const getOwned = async (id: string, userId: string) => {
  if (!mongoose.isValidObjectId(id)) throw new AppError("Invalid appointment id", 400);
  await completePastAppointments(userId);
  const appt = await Appointment.findById(id);
  if (!appt) throw new AppError("Appointment not found", 404);
  if (appt.user.toString() !== userId) {
    throw new AppError("You do not have access to this appointment", 403);
  }
  return appt;
};

const toResponse = (a: any) => ({
  id: a._id,
  title: a.title,
  notes: a.notes,
  date: a.date,
  time: a.time,
  status: a.status,
  createdAt: a.createdAt,
  updatedAt: a.updatedAt,
});

/* ---------- controllers ---------- */

// POST /api/appointments
export const createAppointment = async (req: Request, res: Response) => {
  const { title, notes, date, time } = req.body;
  const startAt = checkSlot(date, time);

  // If another user holds this slot (even at the very same millisecond), MongoDB's
  // unique index makes this insert fail with code 11000 -> errorHandler returns 409.
  const appt = await Appointment.create({ user: req.userId, title, notes, date, time, startAt });

  res.status(201).json({ success: true, message: "Appointment booked successfully", data: toResponse(appt) });
};

// GET /api/appointments?status=Pending
export const getMyAppointments = async (req: Request, res: Response) => {
  const userId = req.userId as string;
  await completePastAppointments(userId);

  const filter: Record<string, unknown> = { user: userId };
  const status = req.query.status;
  if (status !== undefined) {
    if (typeof status !== "string" || !(STATUSES as readonly string[]).includes(status)) {
      throw new AppError(`status must be one of: ${STATUSES.join(", ")}`, 400);
    }
    filter.status = status;
  }

  const items = await Appointment.find(filter).sort({ startAt: 1 });
  res.status(200).json({ success: true, count: items.length, data: items.map(toResponse) });
};

// GET /api/appointments/available-slots?date=YYYY-MM-DD   (date defaults to today)
export const getAvailableSlots = async (req: Request, res: Response) => {
  const date = typeof req.query.date === "string" && req.query.date ? req.query.date.trim() : todayString();

  if (!isValidDate(date)) {
    throw new AppError("date must be a real date in YYYY-MM-DD format", 400);
  }
  if (date < todayString()) {
    throw new AppError("Cannot view slots for a past date", 400);
  }

  // Times already held by an active appointment (any user) on that day
  const taken = await Appointment.find({ date, isActive: true }).select("time");
  const takenTimes = new Set(taken.map((a) => a.time));

  const availableSlots = generateDaySlots().filter(
    (time) => !takenTimes.has(time) && !isPast(buildStartAt(date, time))
  );

  res.status(200).json({
    success: true,
    data: { date, slotDurationMinutes: env.slotDurationMinutes, count: availableSlots.length, availableSlots },
  });
};

// GET /api/appointments/:id
export const getAppointmentById = async (req: Request, res: Response) => {
  const appt = await getOwned(req.params.id as string, req.userId as string);
  res.status(200).json({ success: true, data: toResponse(appt) });
};

// PUT /api/appointments/:id
export const updateAppointment = async (req: Request, res: Response) => {
  const appt = await getOwned(req.params.id as string, req.userId as string);

  if (!ACTIVE_STATUSES.includes(appt.status)) {
    throw new AppError(`A ${appt.status} appointment cannot be updated`, 400);
  }

  const { title, notes, date, time } = req.body;
  const newDate = date ?? appt.date;
  const newTime = time ?? appt.time;

  if (newDate !== appt.date || newTime !== appt.time) {
    appt.startAt = checkSlot(newDate, newTime);
    appt.date = newDate;
    appt.time = newTime;
  }
  if (title !== undefined) appt.title = title;
  if (notes !== undefined) appt.notes = notes;

  await appt.save(); // unique index protects the new slot too (409 if taken)

  res.status(200).json({ success: true, message: "Appointment updated successfully", data: toResponse(appt) });
};

// PATCH /api/appointments/:id/cancel
export const cancelAppointment = async (req: Request, res: Response) => {
  const appt = await getOwned(req.params.id as string, req.userId as string);

  if (appt.status === "Cancelled") throw new AppError("Appointment is already cancelled", 400);
  if (appt.status === "Completed") throw new AppError("A completed appointment cannot be cancelled", 400);

  appt.status = "Cancelled"; // pre-save hook sets isActive=false, which frees the slot
  await appt.save();

  res.status(200).json({ success: true, message: "Appointment cancelled successfully", data: toResponse(appt) });
};
