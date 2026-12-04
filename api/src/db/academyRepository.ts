/**
 * Eren — Umut'un AcademyRepository arayüzü için Prisma adaptörü.
 * Modül içerikleri prisma/seed.ts ile yüklenir; yalnızca yayımlanmış modüller listelenir.
 */
import type {
  AcademyLevel,
  AcademyModule,
  AcademyModuleDetail,
  AcademyRepository,
} from "../modules/academy/academy.service.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { prisma as defaultClient } from "../lib/prisma.js";

const summarySelect = {
  id: true,
  title: true,
  summary: true,
  level: true,
  estimatedMinutes: true,
} as const;

export function createPrismaAcademyRepository(
  client: Pick<PrismaClient, "academyModule" | "academyProgress"> = defaultClient,
): AcademyRepository {
  return {
    async listModules(level?: AcademyLevel): Promise<AcademyModule[]> {
      return client.academyModule.findMany({
        where: { published: true, ...(level ? { level } : {}) },
        orderBy: [{ order: "asc" }, { id: "asc" }],
        select: summarySelect,
      });
    },

    async findModuleById(id: string): Promise<AcademyModuleDetail | null> {
      return client.academyModule.findFirst({
        where: { id, published: true },
        select: { ...summarySelect, contentMarkdown: true },
      });
    },

    async saveProgress(progress) {
      const data = {
        completed: progress.completed,
        score: progress.score,
        completedAt: new Date(progress.completedAt),
      };
      const row = await client.academyProgress.upsert({
        where: { userId_moduleId: { userId: progress.userId, moduleId: progress.moduleId } },
        create: { userId: progress.userId, moduleId: progress.moduleId, ...data },
        update: data,
      });
      return {
        userId: row.userId,
        moduleId: row.moduleId,
        completed: row.completed,
        score: row.score,
        completedAt: row.completedAt.toISOString(),
      };
    },
  };
}
