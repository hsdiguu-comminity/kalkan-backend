import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

vi.mock("../../src/middlewares/authenticate.js", () => ({
  getPrincipal: () => ({ userId: "u1", role: "user", expiresAt: Date.now() + 60_000 }),
}));

vi.mock("../../src/modules/users/users.service.js", async (orig) => {
  const actual = await orig<typeof import("../../src/modules/users/users.service.js")>();
  return {
    ...actual,
    getProfile: vi.fn(),
    updateProfile: vi.fn(),
    listAnalyses: vi.fn(),
    getNotificationSettings: vi.fn(),
    updateNotificationSettings: vi.fn(),
  };
});

import { createUsersRouter } from "../../src/modules/users/users.routes.js";
import * as service from "../../src/modules/users/users.service.js";

const app = express();
app.use(express.json());
app.use("/users", createUsersRouter((_req, _res, next) => next()));
app.use((err: any, _req: any, res: any, _next: any) =>
  res.status(err.name === "ZodError" ? 400 : err.status ?? 500).json({ error: err.message })
);

beforeEach(() => vi.clearAllMocks());

describe("users", () => {
  it("GET /users/me profili döner", async () => {
    vi.mocked(service.getProfile).mockResolvedValue({ id: "u1", name: "Ayşe" } as any);
    const res = await request(app).get("/users/me");
    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Ayşe");
  });

  it("PATCH /users/me geçersiz telefonu reddeder", async () => {
    const res = await request(app).patch("/users/me").send({ phone: "abc" });
    expect(res.status).toBe(400);
    expect(service.updateProfile).not.toHaveBeenCalled();
  });

  it("GET /users/me/analyses sayfalamayı uygular", async () => {
    vi.mocked(service.listAnalyses).mockResolvedValue({ items: [], total: 0, page: 2, limit: 10 });
    const res = await request(app).get("/users/me/analyses?page=2&limit=10");
    expect(res.status).toBe(200);
    expect(service.listAnalyses).toHaveBeenCalledWith("u1", 2, 10);
  });

  it("PUT /users/me/notification-settings ayarı günceller", async () => {
    vi.mocked(service.updateNotificationSettings).mockResolvedValue({ push: false, email: true } as any);
    const res = await request(app).put("/users/me/notification-settings").send({ push: false });
    expect(res.status).toBe(200);
    expect(res.body.push).toBe(false);
  });
});