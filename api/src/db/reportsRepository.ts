/**
 * Eren — Umut'un ReportsRepository arayüzü için Prisma adaptörü.
 *
 * ReportsService title/description/targetValue alanlarını depoya vermeden önce maskeler.
 * Bu adaptör ek bir güvenlik ağı olarak maskelenmemiş IBAN/telefon kalırsa yazmayı reddeder.
 */
import type {
  ReportCategory,
  ReportItem,
  ReportStatus,
  ReportsRepository,
} from "../modules/reports/reports.service.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { Prisma, prisma as defaultClient } from "../lib/prisma.js";
import { containsUnmaskedPii } from "../lib/masking.js";

type ReportRow = {
  id: string;
  reporterId: string;
  category: ReportCategory;
  title: string;
  description: string;
  targetValue: string | null;
  evidenceUploadIds: string[];
  status: ReportStatus;
  createdAt: Date;
  updatedAt: Date;
};

const reportSelect = {
  id: true,
  reporterId: true,
  category: true,
  title: true,
  description: true,
  targetValue: true,
  evidenceUploadIds: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} as const;

export function toReportItem(row: ReportRow): ReportItem {
  return {
    id: row.id,
    userId: row.reporterId,
    category: row.category,
    title: row.title,
    description: row.description,
    targetValue: row.targetValue,
    evidenceUploadIds: [...row.evidenceUploadIds],
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function assertMasked(...values: (string | null | undefined)[]): void {
  for (const value of values) {
    if (value && containsUnmaskedPii(value)) {
      throw new Error("İhbar metninde maskelenmemiş kişisel veri var; kayıt reddedildi.");
    }
  }
}

type ReportPatch = Parameters<ReportsRepository["update"]>[1];

export function createPrismaReportsRepository(
  client: Pick<PrismaClient, "report"> = defaultClient,
): ReportsRepository {
  return {
    async create(item) {
      assertMasked(item.title, item.description, item.targetValue);
      const row = await client.report.create({
        data: {
          id: item.id,
          reporterId: item.userId,
          category: item.category,
          title: item.title,
          description: item.description,
          targetValue: item.targetValue,
          evidenceUploadIds: [...item.evidenceUploadIds],
          status: item.status,
          createdAt: new Date(item.createdAt),
          updatedAt: new Date(item.updatedAt),
        },
        select: reportSelect,
      });
      return toReportItem(row);
    },

    async findById(id) {
      const row = await client.report.findUnique({ where: { id }, select: reportSelect });
      return row ? toReportItem(row) : null;
    },

    async list(params) {
      const where = {
        ...(params.userId ? { reporterId: params.userId } : {}),
        ...(params.status ? { status: params.status } : {}),
        ...(params.category ? { category: params.category } : {}),
      };
      const [rows, total] = await Promise.all([
        client.report.findMany({
          where,
          orderBy: { createdAt: "desc" },
          skip: (params.page - 1) * params.limit,
          take: params.limit,
          select: reportSelect,
        }),
        client.report.count({ where }),
      ]);
      return { items: rows.map(toReportItem), total };
    },

    async update(id, patch: ReportPatch) {
      assertMasked(patch.title, patch.description, patch.targetValue);
      try {
        const row = await client.report.update({
          where: { id },
          data: {
            ...(patch.title !== undefined ? { title: patch.title } : {}),
            ...(patch.description !== undefined ? { description: patch.description } : {}),
            ...(patch.targetValue !== undefined ? { targetValue: patch.targetValue } : {}),
            ...(patch.status !== undefined ? { status: patch.status } : {}),
            ...(patch.updatedAt !== undefined ? { updatedAt: new Date(patch.updatedAt) } : {}),
          },
          select: reportSelect,
        });
        return toReportItem(row);
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") return null;
        throw error;
      }
    },

    async delete(id) {
      const result = await client.report.deleteMany({ where: { id } });
      return result.count > 0;
    },
  };
}
