import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";

// Prints the method and URL of every request
export const logger = (req: Request, _res: Response, next: NextFunction) => {
  console.log(`${new Date().toISOString()}  ${req.method} ${req.originalUrl}`);
  next();
};

// Blocks requests that do not carry a valid "Authorization: Bearer <token>"
export const checkToken = (req: Request, res: Response, next: NextFunction) => {
  const header = req.headers.authorization;

  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ success: false, message: "Token missing" });
  }

  const token = header.split(" ")[1] as string;

  try {
    const decoded = jwt.verify(token, env.jwtSecret) as jwt.JwtPayload;
    if (!decoded.id) throw new Error("bad payload");
    req.userId = decoded.id as string;
    next();
  } catch {
    return res.status(401).json({ success: false, message: "Invalid or expired token" });
  }
};
