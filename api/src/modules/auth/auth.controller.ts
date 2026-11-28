import type { Request, Response, NextFunction } from "express";
import { loginSchema, refreshSchema, registerSchema } from "./auth.schema.js";
import {
  AuthError,
  loginUser,
  refreshSession,
  registerUser,
} from "./auth.service.js";

function handleAuthError(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof AuthError) {
    res.status(err.statusCode).json({ message: err.message });
    return;
  }
  next(err);
}

export async function register(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        message: "Geçersiz kayıt bilgileri.",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await registerUser(parsed.data.email, parsed.data.password);
    res.status(201).json(result);
  } catch (err) {
    handleAuthError(err, res, next);
  }
}

export async function login(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        message: "Geçersiz giriş bilgileri.",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await loginUser(parsed.data.email, parsed.data.password);
    res.status(200).json(result);
  } catch (err) {
    handleAuthError(err, res, next);
  }
}

export async function refresh(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = refreshSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        message: "Geçersiz refresh token isteği.",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await refreshSession(parsed.data.refreshToken);
    res.status(200).json(result);
  } catch (err) {
    handleAuthError(err, res, next);
  }
}