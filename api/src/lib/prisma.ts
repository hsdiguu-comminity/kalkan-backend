/**
 * Eren — Prisma istemcisi (PostgreSQL, @prisma/adapter-pg).
 *
 * İstemci ilk kullanımda oluşturulur; böylece DATABASE_URL olmadan çalışan testler
 * bu dosyayı içe aktardığında hata almaz.
 */
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../generated/prisma/client.js";

let client: PrismaClient | undefined;

export function getPrisma(): PrismaClient {
  if (!client) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL tanımlı değil (.env.example dosyasına bakın).");
    }
    client = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  }
  return client;
}

/**
 * Servislerde `prisma.user.findMany(...)` biçiminde kullanılır. Gerçek istemci ilk
 * erişimde getPrisma() ile oluşturulur.
 */
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, property) {
    const real = getPrisma();
    const value: unknown = Reflect.get(real, property, real);
    return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(real) : value;
  },
});

export async function disconnectPrisma(): Promise<void> {
  await client?.$disconnect();
  client = undefined;
}

/** Testlerde sahte istemci vermek için. */
export function setPrismaForTesting(testClient: PrismaClient | undefined): void {
  client = testClient;
}

/** PostgreSQL serializable çakışması (P2034) veya unique ihlali (P2002) mi? */
export function isRetryableTransactionError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === "P2034" || error.code === "P2002")
  );
}

export { Prisma };
