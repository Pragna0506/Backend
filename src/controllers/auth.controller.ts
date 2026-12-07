import type { Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { User } from "../models/user.model";
import { AppError } from "../utils/AppError";
import { env } from "../config/env";

export const signupSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters"),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Za-z]/, "Password must contain a letter")
    .regex(/\d/, "Password must contain a number"),
  phone: z.string().trim().min(7, "Phone looks too short").max(15, "Phone looks too long").optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

// POST /api/auth/signup
export const signup = async (req: Request, res: Response) => {
  const { name, email, password, phone } = req.body;

  const exists = await User.findOne({ email });
  if (exists) throw new AppError("Email is already registered", 409);

  const hashed = await bcrypt.hash(password, 10); // never store the plain password
  const user = await User.create({ name, email, password: hashed, phone });

  res.status(201).json({
    success: true,
    message: "User registered successfully",
    data: { id: user._id, name: user.name, email: user.email, phone: user.phone },
  });
};

// POST /api/auth/login
export const login = async (req: Request, res: Response) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select("+password");
  const ok = user ? await bcrypt.compare(password, user.password) : false;
  // Same message for wrong email and wrong password, so attackers can't tell which was wrong
  if (!user || !ok) throw new AppError("Invalid email or password", 401);

  const token = jwt.sign({ id: user._id.toString() }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions["expiresIn"],
  });

  res.status(200).json({
    success: true,
    message: "Login successful",
    token,
    data: { id: user._id, name: user.name, email: user.email },
  });
};

// GET /api/auth/profile
export const getProfile = async (req: Request, res: Response) => {
  const user = await User.findById(req.userId);
  if (!user) throw new AppError("User not found", 404);

  res.status(200).json({
    success: true,
    data: { id: user._id, name: user.name, email: user.email, phone: user.phone, createdAt: (user as any).createdAt },
  });
};
