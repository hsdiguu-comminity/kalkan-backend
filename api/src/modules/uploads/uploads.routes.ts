import { Router } from "express";
import type { RequestHandler } from "express";
import { getPrincipal } from "../../middlewares/authenticate.js";
import { uploadScreenshot } from "../../middlewares/upload.js";
import { uploadFile } from "../../lib/storage.js";
import { analyzeScreenshot } from "../../lib/aiClient.js"; // Kullanıcı-3'ün yazdığı AI istemcisi (OCR)

export function createUploadsRouter(authenticate: RequestHandler) {
  const router = Router();

  // POST /uploads/screenshot -> depola + OCR analizi için AI servisine ilet
  router.post("/screenshot", authenticate, uploadScreenshot, async (req, res, next) => {
    try {
      const file = req.file!;
      const userId = getPrincipal(req).userId;

      const { key } = await uploadFile({
        userId,
        buffer: file.buffer,
        mimeType: file.mimetype,
      });

      const analysis = await analyzeScreenshot({ userId, storageKey: key, image: file.buffer });

      res.status(201).json({ key, analysis });
    } catch (err) {
      next(err);
    }
  });

  return router;
}