import { Router } from 'express';
import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { toolsClient } from '../../lib/toolsClient.js';

const router = Router();

const emailHeaderSchema = z.object({
  raw_header: z.string().min(10, 'Geçerli bir e-posta başlığı giriniz.'),
});

router.post(
  '/email-header',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const validatedData = emailHeaderSchema.parse(req.body);
      const analysisResult = await toolsClient.analyzeEmailHeader(validatedData.raw_header);
      
      res.status(200).json({
        success: true,
        data: analysisResult,
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;