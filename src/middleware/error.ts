import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import mongoose from "mongoose";
import { AppError } from "../utils/AppError";
import { env } from "../config/env";

export const notFound = (req: Request, res: Response) => {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
};

// One place that turns every error into a consistent JSON response
export const errorHandler = (err: any, _req: Request, res: Response, _next: NextFunction) => {
  // Our own errors
  if (err instanceof AppError) {
    return res
      .status(err.statusCode)
      .json({ success: false, message: err.message, ...(err.errors ? { errors: err.errors } : {}) });
  }

  // Input validation (zod)
  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: err.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
    });
  }

  // MongoDB unique index violation -> duplicate slot or duplicate email
  if (err?.code === 11000) {
    const fields = Object.keys(err.keyPattern ?? {});
    if (fields.includes("email")) {
      return res.status(409).json({ success: false, message: "Email is already registered" });
    }
    return res.status(409).json({ success: false, message: "This date and time slot is already booked" });
  }

  // Mongoose schema validation / bad ObjectId
  if (err instanceof mongoose.Error.ValidationError) {
    return res.status(400).json({ success: false, message: err.message });
  }
  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({ success: false, message: `Invalid value for ${err.path}` });
  }

  // Malformed JSON body
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ success: false, message: "Invalid JSON in request body" });
  }

  console.error(err);
  res.status(500).json({
    success: false,
    message: "Internal server error",
    ...(env.isProduction ? {} : { detail: err?.message }),
  });
};
