import { z } from "zod";
import { prisma } from "../../lib/prisma.js";

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().regex(/^\+?[0-9]{10,15}$/).optional(),
});

export const notificationSettingsSchema = z.object({
  push: z.boolean().optional(),
  email: z.boolean().optional(),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export async function getProfile(userId: string) {
  return prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { id: true, name: true, email: true, phone: true, role: true, createdAt: true },
  });
}

export async function updateProfile(userId: string, data: z.infer<typeof updateProfileSchema>) {
  return prisma.user.update({
    where: { id: userId },
    data,
    select: { id: true, name: true, email: true, phone: true },
  });
}

export async function listAnalyses(userId: string, page: number, limit: number) {
  const [items, total] = await Promise.all([
    prisma.analysis.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.analysis.count({ where: { userId } }),
  ]);
  return { items, total, page, limit };
}

export async function getNotificationSettings(userId: string) {
  return prisma.notificationSettings.upsert({
    where: { userId },
    update: {},
    create: { userId, push: true, email: true },
  });
}

export async function updateNotificationSettings(
  userId: string,
  data: z.infer<typeof notificationSettingsSchema>
) {
  return prisma.notificationSettings.upsert({
    where: { userId },
    update: data,
    create: { userId, push: data.push ?? true, email: data.email ?? true },
  });
}
