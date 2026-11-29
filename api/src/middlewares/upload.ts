import multer from "multer";
import type { Request, Response, NextFunction } from "express";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME = ["image/png", "image/jpeg", "image/webp"];

const multerUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (_req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
    if (!ALLOWED_MIME.includes(file.mimetype)) {
      return cb(new Error("Yalnızca PNG, JPEG veya WebP yüklenebilir."));
    }
    cb(null, true);
  },
});

// Dosyanın gerçek türünü ilk baytlardan (magic bytes) doğrular
function hasValidSignature(buf: Buffer): boolean {
  const png = buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const jpg = buf.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  const webp =
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP";
  return png || jpg || webp;
}

export function uploadScreenshot(req: Request, res: Response, next: NextFunction) {
  multerUpload.single("file")(req, res, (err: unknown) => {
    if (err) {
      const tooBig = (err as { code?: string }).code === "LIMIT_FILE_SIZE";
      return res.status(400).json({
        error: tooBig ? "Dosya 5 MB'tan büyük olamaz." : (err as Error).message,
      });
    }
    if (!req.file) {
      return res.status(400).json({ error: "Dosya bulunamadı (alan adı: file)." });
    }
    if (!hasValidSignature(req.file.buffer)) {
      return res.status(400).json({ error: "Dosya içeriği geçerli bir görsel değil." });
    }
    next();
  });
}
