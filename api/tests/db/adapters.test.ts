// Adaptörlerin eşleme ve hata davranışı testleri. Gerçek PostgreSQL gerektirmez; Prisma
// istemcisi sahte nesneyle değiştirilir. Gerçek transaction/kilit davranışı
// docker compose ile ayağa kalkan veritabanında ayrıca doğrulanmalıdır.
import { describe, expect, it, vi } from "vitest";
import { Prisma } from "../../src/lib/prisma.js";
import { createPrismaSupportStore } from "../../src/db/supportStore.js";
import { createPrismaTwoFactorStore } from "../../src/db/twoFactorStore.js";
import { createPrismaReportsRepository } from "../../src/db/reportsRepository.js";
import { createPrismaAcademyRepository } from "../../src/db/academyRepository.js";
import { createPrismaConversationOwners } from "../../src/db/index.js";
import type { SupportSession } from "../../src/modules/support/handoff.service.js";

function knownError(code: string): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError("test", { code, clientVersion: "test" });
}

const sessionRow = {
  id: "s1",
  conversationId: "c1",
  userId: "u1",
  agentId: null,
  status: "queued" as const,
  source: "user_request" as const,
  revision: 1,
  createdAt: new Date("2026-12-01T10:00:00.000Z"),
  updatedAt: new Date("2026-12-01T10:00:00.000Z"),
  closedAt: null,
  closeReason: null,
};

describe("createPrismaSupportStore", () => {
  function fakeClient(tx: unknown, failures: unknown[] = []) {
    const $transaction = vi.fn(async (work: (tx: unknown) => Promise<unknown>, options: unknown) => {
      const failure = failures.shift();
      if (failure) throw failure;
      expect(options).toEqual({ isolationLevel: "Serializable" });
      return work(tx);
    });
    return { $transaction } as never;
  }

  it("oturumu ISO tarihli SupportSession olarak döndürür ve kaydeder", async () => {
    const tx = {
      supportSession: {
        findUnique: vi.fn().mockResolvedValue(sessionRow),
        upsert: vi.fn().mockResolvedValue(sessionRow),
      },
      supportAgentOffer: { findFirst: vi.fn().mockResolvedValue({ id: "o1" }) },
      supportOutboxEvent: { create: vi.fn().mockResolvedValue({}) },
    };
    const store = createPrismaSupportStore({ client: fakeClient(tx), now: () => new Date("2026-12-01T10:01:00Z") });

    const found = await store.transaction(async (t) => {
      const session = await t.findByConversationId("c1");
      expect(await t.hasAgentOffer("s1", "a1")).toBe(true);
      const next: SupportSession = { ...session!, revision: 2 };
      await t.saveSession(next);
      await t.appendOutbox({ id: "support:s1:2", type: "support.queued", session: next });
      return session;
    });

    expect(found).toMatchObject({ id: "s1", createdAt: "2026-12-01T10:00:00.000Z", closedAt: null });
    expect(tx.supportAgentOffer.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { sessionId: "s1", agentId: "a1", revokedAt: null, expiresAt: { gt: new Date("2026-12-01T10:01:00Z") } },
      }),
    );
    expect(tx.supportSession.upsert.mock.calls[0]?.[0]).toMatchObject({
      where: { id: "s1" },
      update: { revision: 2, createdAt: new Date("2026-12-01T10:00:00.000Z") },
    });
    expect(tx.supportOutboxEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ id: "support:s1:2", sessionId: "s1", type: "support.queued" }),
    });
  });

  it("serialization ve unique çakışmalarında callback'i yeniden çalıştırır", async () => {
    const client = fakeClient({}, [knownError("P2034"), knownError("P2002")]);
    const work = vi.fn().mockResolvedValue("ok");
    const store = createPrismaSupportStore({ client, maxAttempts: 3 });

    await expect(store.transaction(work)).resolves.toBe("ok");
    expect(work).toHaveBeenCalledTimes(1);
    expect((client as { $transaction: ReturnType<typeof vi.fn> }).$transaction).toHaveBeenCalledTimes(3);
  });

  it("deneme hakkı bitince veya tekrar edilemeyen hatada hatayı iletir", async () => {
    const retryable = createPrismaSupportStore({
      client: fakeClient({}, [knownError("P2034"), knownError("P2034")]),
      maxAttempts: 2,
    });
    await expect(retryable.transaction(async () => "x")).rejects.toMatchObject({ code: "P2034" });

    const fatal = createPrismaSupportStore({ client: fakeClient({}, [new Error("bağlantı koptu")]) });
    await expect(fatal.transaction(async () => "x")).rejects.toThrow("bağlantı koptu");
  });
});

describe("createPrismaTwoFactorStore", () => {
  const record = {
    enabled: true,
    secret: "v1:enc",
    pendingSecret: null,
    pendingExpiresAt: null,
    lastUsedStep: 59_000_000,
    version: 2,
  };

  it("kaydı sayılara çevirerek okur", async () => {
    const client = {
      twoFactor: {
        findUnique: vi.fn().mockResolvedValue({
          ...record,
          pendingExpiresAt: new Date(1_000),
          lastUsedStep: 59_000_000n,
        }),
      },
    };
    const store = createPrismaTwoFactorStore(client as never);
    await expect(store.find("u1")).resolves.toEqual({ ...record, pendingExpiresAt: 1_000 });
  });

  it("sürüm tutuyorsa yazar, araya yazma girdiyse false döner", async () => {
    const updateMany = vi.fn().mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    const store = createPrismaTwoFactorStore({ twoFactor: { updateMany } } as never);

    await expect(store.save("u1", record, 1)).resolves.toBe(true);
    await expect(store.save("u1", record, 1)).resolves.toBe(false);
    expect(updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", version: 1 },
      data: expect.objectContaining({ version: 2, lastUsedStep: 59_000_000n }),
    });
  });

  it("eşzamanlı ilk kayıtta kaybeden false alır", async () => {
    const create = vi.fn().mockResolvedValueOnce({}).mockRejectedValueOnce(knownError("P2002"));
    const store = createPrismaTwoFactorStore({ twoFactor: { create } } as never);

    await expect(store.save("u1", { ...record, version: 1 }, null)).resolves.toBe(true);
    await expect(store.save("u1", { ...record, version: 1 }, null)).resolves.toBe(false);
  });
});

describe("createPrismaReportsRepository", () => {
  const row = {
    id: "r1",
    reporterId: "u1",
    category: "fake_sms" as const,
    title: "Sahte kargo SMS'i",
    description: "0532*****67 numarasından mesaj geldi.",
    targetValue: null,
    evidenceUploadIds: [],
    status: "pending" as const,
    createdAt: new Date("2026-12-01T10:00:00.000Z"),
    updatedAt: new Date("2026-12-01T10:00:00.000Z"),
  };

  it("userId ↔ reporterId eşler ve sayfalı listeler", async () => {
    const findMany = vi.fn().mockResolvedValue([row]);
    const count = vi.fn().mockResolvedValue(1);
    const repo = createPrismaReportsRepository({ report: { findMany, count } } as never);

    const result = await repo.list({ userId: "u1", status: "pending", page: 2, limit: 10 });

    expect(result).toEqual({
      items: [expect.objectContaining({ id: "r1", userId: "u1", createdAt: "2026-12-01T10:00:00.000Z" })],
      total: 1,
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { reporterId: "u1", status: "pending" }, skip: 10, take: 10 }),
    );
  });

  it("maskelenmemiş telefon/IBAN içeren ihbarı yazmaz", async () => {
    const create = vi.fn();
    const repo = createPrismaReportsRepository({ report: { create } } as never);

    await expect(
      repo.create({
        id: "r2",
        userId: "u1",
        category: "fraud_iban",
        title: "IBAN dolandırıcılığı",
        description: "TR330006100519786457841326 hesabına para istendi",
        targetValue: null,
        evidenceUploadIds: [],
        status: "pending",
        createdAt: "2026-12-01T10:00:00.000Z",
        updatedAt: "2026-12-01T10:00:00.000Z",
      }),
    ).rejects.toThrow("maskelenmemiş");
    expect(create).not.toHaveBeenCalled();
  });

  it("bulunamayan kaydı güncellerken null, silerken false döner", async () => {
    const repo = createPrismaReportsRepository({
      report: {
        update: vi.fn().mockRejectedValue(knownError("P2025")),
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
    } as never);

    await expect(repo.update("yok", { status: "verified" })).resolves.toBeNull();
    await expect(repo.delete("yok")).resolves.toBe(false);
  });
});

describe("createPrismaAcademyRepository", () => {
  it("yalnızca yayımlanmış modülleri listeler ve ilerlemeyi upsert eder", async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const upsert = vi.fn().mockResolvedValue({
      userId: "u1",
      moduleId: "mod_phishing_101",
      completed: true,
      score: 80,
      completedAt: new Date("2026-12-01T10:00:00.000Z"),
    });
    const repo = createPrismaAcademyRepository({
      academyModule: { findMany },
      academyProgress: { upsert },
    } as never);

    await repo.listModules("beginner");
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { published: true, level: "beginner" } }));

    const saved = await repo.saveProgress({
      userId: "u1",
      moduleId: "mod_phishing_101",
      completed: true,
      score: 80,
      completedAt: "2026-12-01T10:00:00.000Z",
    });
    expect(saved.completedAt).toBe("2026-12-01T10:00:00.000Z");
    expect(upsert.mock.calls[0]?.[0]).toMatchObject({
      where: { userId_moduleId: { userId: "u1", moduleId: "mod_phishing_101" } },
    });
  });
});

describe("createPrismaConversationOwners", () => {
  it("silinmemiş sohbetin sahibini döndürür", async () => {
    const findFirst = vi.fn().mockResolvedValueOnce({ userId: "u1" }).mockResolvedValueOnce(null);
    const owners = createPrismaConversationOwners({ conversation: { findFirst } } as never);

    await expect(owners.getOwnerId("c1")).resolves.toBe("u1");
    await expect(owners.getOwnerId("c2")).resolves.toBeNull();
    expect(findFirst).toHaveBeenCalledWith({ where: { id: "c1", deletedAt: null }, select: { userId: true } });
  });
});
