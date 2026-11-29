import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
// Kullanıcı-10'un ihbar servisi: moderasyon onun fonksiyonlarını kullanır
import * as reportsService from "../reports/reports.service.js";

export const roleSchema = z.object({ role: z.enum(["USER", "EXPERT", "ADMIN"]) });
export const moderationSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  note: z.string().max(500).optional(),
});

export async function listUsers(page: number, limit: number) {
  const [items, total] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      select: { id: true, name: true, email: true, role: true, createdAt: true },
    }),
    prisma.user.count(),
  ]);
  return { items, total, page, limit };
}

export async function changeRole(adminId: string, targetId: string, role: "USER" | "EXPERT" | "ADMIN") {
  if (adminId === targetId) {
    throw Object.assign(new Error("Kendi rolünüzü değiştiremezsiniz."), { status: 400 });
  }
  return prisma.user.update({
    where: { id: targetId },
    data: { role },
    select: { id: true, name: true, role: true },
  });
}

export async function listPendingReports(page: number, limit: number) {
  return reportsService.list({ status: "PENDING", page, limit });
}

export async function moderateReport(
  reportId: string,
  moderatorId: string,
  data: z.infer<typeof moderationSchema>
) {
  return reportsService.updateStatus(reportId, { ...data, moderatorId });
}
