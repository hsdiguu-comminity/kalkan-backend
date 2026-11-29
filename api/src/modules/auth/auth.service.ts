import { hashPassword, verifyPassword } from "../../lib/password.js";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../../lib/jwt.js";

export class AuthError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "AuthError";
    this.statusCode = statusCode;
  }
}

interface StoredUser {
  id: string;
  email: string;
  passwordHash: string;
}

// Geçici bellek içi kullanıcı listesi (gerçek DB/repository bağlanana kadar)
const usersByEmail = new Map<string, StoredUser>();
let nextUserId = 1;

export async function registerUser(email: string, password: string) {
  const normalizedEmail = email.trim().toLowerCase();

  if (usersByEmail.has(normalizedEmail)) {
    throw new AuthError("Bu e-posta adresi zaten kayıtlı.", 409);
  }

  const passwordHash = await hashPassword(password);
  const newUser: StoredUser = {
    id: String(nextUserId++),
    email: normalizedEmail,
    passwordHash,
  };

  usersByEmail.set(normalizedEmail, newUser);

  const accessToken = signAccessToken({ sub: newUser.id, email: newUser.email });
  const refreshToken = signRefreshToken({ sub: newUser.id, email: newUser.email });

  return {
    user: {
      id: newUser.id,
      email: newUser.email,
    },
    accessToken,
    refreshToken,
  };
}

export async function loginUser(email: string, password: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = usersByEmail.get(normalizedEmail);

  if (!user) {
    throw new AuthError("E-posta veya parola hatalı.", 401);
  }

  const isValid = await verifyPassword(password, user.passwordHash);
  if (!isValid) {
    throw new AuthError("E-posta veya parola hatalı.", 401);
  }

  const accessToken = signAccessToken({ sub: user.id, email: user.email });
  const refreshToken = signRefreshToken({ sub: user.id, email: user.email });

  return {
    user: {
      id: user.id,
      email: user.email,
    },
    accessToken,
    refreshToken,
  };
}

export async function refreshSession(refreshToken: string) {
  try {
    const payload = verifyRefreshToken(refreshToken);
    const accessToken = signAccessToken({
      sub: payload.sub,
      email: payload.email,
    });
    const nextRefreshToken = signRefreshToken({
      sub: payload.sub,
      email: payload.email,
    });

    return {
      accessToken,
      refreshToken: nextRefreshToken,
    };
  } catch {
    throw new AuthError("Geçersiz veya süresi dolmuş refresh token.", 401);
  }
}