import mongoose, { Schema, Types } from "mongoose";

export const STATUSES = ["Pending", "Confirmed", "Cancelled", "Completed"] as const;
export type AppointmentStatus = (typeof STATUSES)[number];

// Only these statuses hold a slot
export const ACTIVE_STATUSES: AppointmentStatus[] = ["Pending", "Confirmed"];

export interface IAppointment {
  user: Types.ObjectId;
  title: string;
  notes?: string;
  date: string; // "YYYY-MM-DD"
  time: string; // "HH:mm"
  startAt: Date; // exact moment, used for the "no past booking" rule
  status: AppointmentStatus;
  isActive: boolean; // true while status is Pending/Confirmed
}

const appointmentSchema = new Schema<IAppointment>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    notes: { type: String, trim: true, maxlength: 500 },
    date: { type: String, required: true },
    time: { type: String, required: true },
    startAt: { type: Date, required: true },
    status: { type: String, enum: STATUSES, default: "Pending", required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// Keep isActive in sync with status every time a document is saved
appointmentSchema.pre("save", function (next) {
  this.isActive = ACTIVE_STATUSES.includes(this.status);
  next();
});

/*
 * DUPLICATE BOOKING PREVENTION (the key challenge)
 * A unique index on (date, time), but only for active appointments.
 * MongoDB itself rejects a second active booking for the same slot, so even if
 * 100 requests arrive at the same moment, exactly one insert succeeds and the
 * others fail with error code 11000. Cancelled/Completed ones are ignored by
 * the index, so a cancelled slot can be booked again.
 */
appointmentSchema.index(
  { date: 1, time: 1 },
  { unique: true, partialFilterExpression: { isActive: true } }
);

export const Appointment = mongoose.model<IAppointment>("Appointment", appointmentSchema);
