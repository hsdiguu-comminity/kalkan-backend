import { Router } from "express";
import type { RequestHandler } from "express";
import { getPrincipal } from "../../middlewares/authenticate.js";
import * as service from "./users.service.js";

// authenticate middleware'i app.ts'te Amir Ali'nin createAuthentication(...) sonucundan verilir
export function createUsersRouter(authenticate: RequestHandler) {
  const router = Router();
  router.use(authenticate);

  router.get("/me", async (req, res, next) => {
    try {
      res.json(await service.getProfile(getPrincipal(req).userId));
    } catch (err) {
      next(err);
    }
  });

  router.patch("/me", async (req, res, next) => {
    try {
      const data = service.updateProfileSchema.parse(req.body);
      res.json(await service.updateProfile(getPrincipal(req).userId, data));
    } catch (err) {
      next(err);
    }
  });

  router.get("/me/analyses", async (req, res, next) => {
    try {
      const { page, limit } = service.paginationSchema.parse(req.query);
      res.json(await service.listAnalyses(getPrincipal(req).userId, page, limit));
    } catch (err) {
      next(err);
    }
  });

  router.get("/me/notification-settings", async (req, res, next) => {
    try {
      res.json(await service.getNotificationSettings(getPrincipal(req).userId));
    } catch (err) {
      next(err);
    }
  });

  router.put("/me/notification-settings", async (req, res, next) => {
    try {
      const data = service.notificationSettingsSchema.parse(req.body);
      res.json(await service.updateNotificationSettings(getPrincipal(req).userId, data));
    } catch (err) {
      next(err);
    }
  });

  return router;
}