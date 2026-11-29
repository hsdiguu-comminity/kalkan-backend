import jwt from "jsonwebtoken";
import type { AccessTokenVerifier } from "../middlewares/authenticate.js";

export interface TokenPayload {
  sub: string;
  email: string;
  type: "access" | "refresh";
}

function getAccessSecret(): string {
  return (
    process.env.JWT_ACCESS_SECRET ??
    process.env.JWT_SECRET ??
    "dev-access-secret-change-me"
  );
}

function getRefreshSecret(): string {
  return (
    process.env.JWT_REFRESH_SECRET ??
    process.env.JWT_SECRET ??
    "dev-refresh-secret-change-me"
  );
}

export function signAccessToken(payload: { sub: string; email: string }): string {
  return jwt.sign(
    { sub: payload.sub, email: payload.email, type: "access" } satisfies TokenPayload,
    getAccessSecret(),
    { expiresIn: "15m" }
  );
}

export function signRefreshToken(payload: { sub: string; email: string }): string {
  return jwt.sign(
    { sub: payload.sub, email: payload.email, type: "refresh" } satisfies TokenPayload,
    getRefreshSecret(),
    { expiresIn: "7d" }
  );
}

export function verifyAccessToken(token: string): TokenPayload {
  const decoded = jwt.verify(token, getAccessSecret()) as TokenPayload;
  if (decoded.type !== "access") {
    throw new Error("Invalid token type");
  }
  return decoded;
}

export function verifyRefreshToken(token: string): TokenPayload {
  const decoded = jwt.verify(token, getRefreshSecret()) as TokenPayload;
  if (decoded.type !== "refresh") {
    throw new Error("Invalid token type");
  }
  return decoded;
}

export const verifyAccessTokenAdapter: AccessTokenVerifier = async (token, context) => {
  if (context.signal.aborted) {
    return null;
  }

  try {
    const decoded = jwt.verify(token, getAccessSecret()) as jwt.JwtPayload & Partial<TokenPayload>;
    if (decoded.type !== "access" || typeof decoded.sub !== "string" || decoded.sub.length === 0) {
      return null;
    }

    const rawRole = (decoded as { role?: unknown }).role;
    const role =
      rawRole === "user" || rawRole === "expert" || rawRole === "admin" ? rawRole : "user";

    const expiresAt =
      typeof decoded.exp === "number" ? decoded.exp * 1000 : Date.now() + 15 * 60 * 1000;

    return {
      userId: decoded.sub,
      role,
      expiresAt,
    };
  } catch (error) {
    // JWT süresi dolmuş veya imza hatalıysa null döner; beklenmeyen hata varsa fırlatır
    if (error instanceof jwt.JsonWebTokenError) {
      return null;
    }
    throw error;
  }
};