/**
 * Ligação entre o servidor (Hono) e o ambiente do Cloudflare:
 *  - DATABASE_URL  (secret)  : string de conexão do Postgres (Neon)
 *  - SESSION_SECRET (secret) : opcional, segredo de assinatura da sessão
 *  - ADMIN_USER / ADMIN_PASSWORD : opcionais, admin criado com o banco vazio
 *  - PHOTOS (R2)             : bucket com as fotos
 */

/** Parte da API do R2 que o app usa (evita depender dos tipos do Workers, que conflitam com os do DOM). */
export interface R2BucketLike {
  put(key: string, value: ArrayBuffer | ReadableStream, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<{ body: ReadableStream; arrayBuffer(): Promise<ArrayBuffer> } | null>;
  delete(key: string | string[]): Promise<void>;
}

export type Bindings = {
  DATABASE_URL: string;
  SESSION_SECRET?: string;
  ADMIN_USER?: string;
  ADMIN_PASSWORD?: string;
  PHOTOS: R2BucketLike;
};

let current: Bindings | null = null;

/** Chamado a cada requisição (o ambiente é o mesmo durante toda a vida do isolate). */
export function initRuntime(env: Bindings) {
  current = env;
}

export function env(): Bindings {
  if (!current) throw new Error("Ambiente do Cloudflare ainda não inicializado.");
  return current;
}

async function getObject(key: string, type: "stream"): Promise<ReadableStream | null>;
async function getObject(key: string, type: "arrayBuffer"): Promise<ArrayBuffer | null>;
async function getObject(key: string, type: "stream" | "arrayBuffer") {
  const obj = await env().PHOTOS.get(key);
  if (!obj) return null;
  return type === "stream" ? obj.body : obj.arrayBuffer();
}

/** Substitui o antigo `getStore()` do Netlify Blobs; as chaves são as mesmas (inspections/…, materials/… etc.). */
export const photoStore = {
  async set(key: string, data: ArrayBuffer, contentType?: string) {
    await env().PHOTOS.put(key, data, contentType ? { httpMetadata: { contentType } } : undefined);
  },
  get: (key: string, opts: { type: "stream" | "arrayBuffer" }) => getObject(key, opts.type as any) as Promise<any>,
  async delete(key: string) {
    await env().PHOTOS.delete(key);
  },
};
