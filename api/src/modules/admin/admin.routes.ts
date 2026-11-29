import { Router } from "express";
import type { RequestHandler } from "express";
import { getPrincipal } from "../../middlewares/authenticate.js";
import { authorize } from "../../middlewares/authorize.js";
import { paginationSchema } from "../users/users.service.js";
import * as service from "./admin.service.js";

export function createAdminRouter(authenticate: RequestHandler) {
  const router = Router();
  router.use(authenticate, authorize("admin"));

  router.get("/users", async (req, res, next) => {
    try {
      const { page, limit } = paginationSchema.parse(req.query);
      res.json(await service.listUsers(page, limit));
    } catch (err) {
      next(err);
    }
  });

  router.patch("/users/:id/role", async (req, res, next) => {
    try {
      const { role } = service.roleSchema.parse(req.body);
      res.json(await service.changeRole(getPrincipal(req).userId, req.params.id, role));
    } catch (err) {
      next(err);
    }
  });

  router.get("/reports", async (req, res, next) => {
    try {
      const { page, limit } = paginationSchema.parse(req.query);
      res.json(await service.listPendingReports(page, limit));
    } catch (err) {
      next(err);
    }
  });

  router.patch("/reports/:id", async (req, res, next) => {
    try {
      const data = service.moderationSchema.parse(req.body);
      res.json(await service.moderateReport(req.params.id, getPrincipal(req).userId, data));
    } catch (err) {
      next(err);
    }
  });

  return router;
}