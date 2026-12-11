import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { env } from "../server/runtime.js";

type Db = ReturnType<typeof create>;
const create = (url: string) => drizzle({ client: neon(url) });

let cached: { url: string; db: Db } | null = null;

function getDb(): Db {
  const url = env().DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não configurada.");
  if (!cached || cached.url !== url) cached = { url, db: create(url) };
  return cached.db;
}

/** Cliente criado sob demanda: no Cloudflare a DATABASE_URL só existe dentro de uma requisição. */
export const db = new Proxy({} as Db, { get: (_t, prop) => (getDb() as any)[prop] });
