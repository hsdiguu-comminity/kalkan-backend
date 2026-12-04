import "dotenv/config";
import { defineConfig } from "prisma/config";

// DATABASE_URL .env dosyasından okunur (bkz. kök dizindeki .env.example).
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DATABASE_URL ?? "",
  },
});
