import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { toolsClient } from '../../lib/toolsClient';

const router = Router();

const emailHeaderSchema = z.object({
  raw_headers: z.string().min(10, "E-posta başlığı en az 10 karakter olmalıdır.")
});

router.post('/email-header', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const validatedData = emailHeaderSchema.parse(req.body);
    const result = await toolsClient.analyzeEmailHeader(validatedData.raw_headers);
    return res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

export default router;