import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema.ts",
  out: "db/migrations",
  // Usado por `npm run db:migrate` (DATABASE_URL=... npm run db:migrate).
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});
