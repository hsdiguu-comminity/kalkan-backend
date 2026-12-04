/**
 * Eren — Kalıcı depo adaptörleri. Servisler bellek içi depolar yerine bunları kullanır:
 *
 *   new ReportsService(createPrismaReportsRepository())
 *   new AcademyService(createPrismaAcademyRepository())
 *   createHandoffService({ store: createPrismaSupportStore(), conversations: createPrismaConversationOwners() })
 *   createTotpService({ store: createPrismaTwoFactorStore(), encryptionKey })
 */
import type { PrismaClient } from "../generated/prisma/client.js";
import { prisma as defaultClient } from "../lib/prisma.js";

export { createPrismaAcademyRepository } from "./academyRepository.js";
export { createPrismaReportsRepository } from "./reportsRepository.js";
export { createPrismaSupportStore } from "./supportStore.js";
export { createPrismaTwoFactorStore } from "./twoFactorStore.js";

/** Furkan'ın sohbet sahipliği kaynağı (handoff servisi için). Silinmiş sohbet null döner. */
export function createPrismaConversationOwners(
  client: Pick<PrismaClient, "conversation"> = defaultClient,
): { getOwnerId(conversationId: string): Promise<string | null> } {
  return {
    async getOwnerId(conversationId) {
      const row = await client.conversation.findFirst({
        where: { id: conversationId, deletedAt: null },
        select: { userId: true },
      });
      return row?.userId ?? null;
    },
  };
}
