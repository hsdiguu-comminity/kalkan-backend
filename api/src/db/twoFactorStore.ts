/**
 * Eren — Amir Ali'nin TwoFactorStore arayüzü için Prisma adaptörü.
 *
 * save() iyimser kilit ile atomiktir: kayıt hâlâ expectedVersion sürümündeyse yazar ve
 * true döner; araya başka bir yazma girdiyse false döner. Böylece aynı TOTP kodu eşzamanlı
 * iki istekte iki kez kabul edilemez.
 */
import type { TwoFactorRecord, TwoFactorStore } from "../modules/auth/totp.service.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { Prisma, prisma as defaultClient } from "../lib/prisma.js";

type TwoFactorRow = {
  enabled: boolean;
  secret: string | null;
  pendingSecret: string | null;
  pendingExpiresAt: Date | null;
  lastUsedStep: bigint | null;
  version: number;
};

export function toTwoFactorRecord(row: TwoFactorRow): TwoFactorRecord {
  return {
    enabled: row.enabled,
    secret: row.secret,
    pendingSecret: row.pendingSecret,
    pendingExpiresAt: row.pendingExpiresAt ? row.pendingExpiresAt.getTime() : null,
    lastUsedStep: row.lastUsedStep === null ? null : Number(row.lastUsedStep),
    version: row.version,
  };
}

function toRowData(record: TwoFactorRecord): TwoFactorRow {
  return {
    enabled: record.enabled,
    secret: record.secret,
    pendingSecret: record.pendingSecret,
    pendingExpiresAt: record.pendingExpiresAt === null ? null : new Date(record.pendingExpiresAt),
    lastUsedStep: record.lastUsedStep === null ? null : BigInt(record.lastUsedStep),
    version: record.version,
  };
}

export function createPrismaTwoFactorStore(
  client: Pick<PrismaClient, "twoFactor"> = defaultClient,
): TwoFactorStore {
  return {
    async find(userId) {
      const row = await client.twoFactor.findUnique({ where: { userId } });
      return row ? toTwoFactorRecord(row) : null;
    },

    async save(userId, record, expectedVersion) {
      const data = toRowData(record);
      if (expectedVersion === null) {
        try {
          await client.twoFactor.create({ data: { userId, ...data } });
          return true;
        } catch (error) {
          // Aynı kullanıcı için eşzamanlı ilk kayıt: kaybeden taraf false alır.
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            return false;
          }
          throw error;
        }
      }
      const result = await client.twoFactor.updateMany({
        where: { userId, version: expectedVersion },
        data,
      });
      return result.count === 1;
    },
  };
}
