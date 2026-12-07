import type { Request, Response, NextFunction } from "express";
import type { ZodTypeAny } from "zod";

// Validates req.body against a zod schema; on success replaces req.body with the cleaned data
export const validateBody =
  (schema: ZodTypeAny) => (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      return next(result.error); // handled by errorHandler -> 400
    }
    req.body = result.data;
    next();
  };
