/**
 * Eren — Hasti'nin SupportStore arayüzü için kalıcı (PostgreSQL) transaction adaptörü.
 *
 * - Her callback SERIALIZABLE transaction içinde çalışır; çakışan kabul/kapatma işlemleri
 *   seri hale gelir. Henüz bulunmayan bir sohbet için eşzamanlı iki oturum oluşturma yarışı
 *   conversation_id unique kısıtı + serializable okuma ile engellenir.
 * - Callback veya commit hatasında oturum ve outbox birlikte rollback edilir.
 * - Serialization (P2034) ve unique (P2002) çakışmalarında callback sınırlı sayıda yeniden
 *   çalıştırılır; bu yüzden callback içinde dış servise yan etki yapılmamalıdır.
 */
import type {
  SupportOutboxEvent,
  SupportSession,
  SupportStore,
  SupportTransaction,
} from "../modules/support/handoff.service.js";
import type { PrismaClient, Prisma as PrismaTypes } from "../generated/prisma/client.js";
import { Prisma, isRetryableTransactionError, prisma as defaultClient } from "../lib/prisma.js";

type TransactionClient = PrismaTypes.TransactionClient;

type SupportSessionRow = {
  id: string;
  conversationId: string;
  userId: string;
  agentId: string | null;
  status: SupportSession["status"];
  source: SupportSession["source"];
  revision: number;
  createdAt: Date;
  updatedAt: Date;
  closedAt: Date | null;
  closeReason: SupportSession["closeReason"];
};

export function toSupportSession(row: SupportSessionRow): SupportSession {
  return Object.freeze({
    id: row.id,
    conversationId: row.conversationId,
    userId: row.userId,
    agentId: row.agentId,
    status: row.status,
    source: row.source,
    revision: row.revision,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    closedAt: row.closedAt ? row.closedAt.toISOString() : null,
    closeReason: row.closeReason,
  });
}

function toRowData(session: SupportSession): SupportSessionRow {
  return {
    id: session.id,
    conversationId: session.conversationId,
    userId: session.userId,
    agentId: session.agentId,
    status: session.status,
    source: session.source,
    revision: session.revision,
    createdAt: new Date(session.createdAt),
    updatedAt: new Date(session.updatedAt),
    closedAt: session.closedAt ? new Date(session.closedAt) : null,
    closeReason: session.closeReason,
  };
}

export function createSupportTransaction(tx: TransactionClient, now: () => Date): SupportTransaction {
  return {
    async findByConversationId(conversationId) {
      const row = await tx.supportSession.findUnique({ where: { conversationId } });
      return row ? toSupportSession(row) : null;
    },

    async findById(sessionId) {
      const row = await tx.supportSession.findUnique({ where: { id: sessionId } });
      return row ? toSupportSession(row) : null;
    },

    async hasAgentOffer(sessionId, agentId) {
      const offer = await tx.supportAgentOffer.findFirst({
        where: { sessionId, agentId, revokedAt: null, expiresAt: { gt: now() } },
        select: { id: true },
      });
      return offer !== null;
    },

    async saveSession(session) {
      const { id, ...data } = toRowData(session);
      await tx.supportSession.upsert({ where: { id }, create: { id, ...data }, update: data });
    },

    async appendOutbox(event: SupportOutboxEvent) {
      await tx.supportOutboxEvent.create({
        data: {
          id: event.id,
          sessionId: event.session.id,
          type: event.type,
          payload: { ...event.session },
        },
      });
    },
  };
}

export interface PrismaSupportStoreOptions {
  client?: Pick<PrismaClient, "$transaction">;
  /** Çakışmada callback en fazla kaç kez çalıştırılır (varsayılan 3). */
  maxAttempts?: number;
  now?: () => Date;
}

export function createPrismaSupportStore(options: PrismaSupportStoreOptions = {}): SupportStore {
  const client = options.client ?? defaultClient;
  const maxAttempts = Math.max(1, options.maxAttempts ?? 3);
  const now = options.now ?? (() => new Date());

  return {
    async transaction<T>(work: (tx: SupportTransaction) => Promise<T>): Promise<T> {
      for (let attempt = 1; ; attempt += 1) {
        try {
          // $transaction ancak commit tamamlandıktan sonra çözülür.
          return await client.$transaction((tx) => work(createSupportTransaction(tx, now)), {
            isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          });
        } catch (error) {
          if (attempt < maxAttempts && isRetryableTransactionError(error)) continue;
          throw error;
        }
      }
    },
  };
}
