/**
 * Copia as fotos do Netlify Blobs (store "wrap-photos") para o bucket R2 "wrap-photos", mantendo as mesmas chaves
 * (inspections/…, vehicle-photos/…, materials/…, material-inspections/…). Assim o banco não precisa mudar.
 *
 * Uso (rode uma vez, no seu computador):
 *   npm i --no-save @netlify/blobs @aws-sdk/client-s3
 *   NETLIFY_SITE_ID=... NETLIFY_TOKEN=... \
 *   R2_ACCOUNT_ID=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... R2_BUCKET=wrap-photos \
 *   node scripts/migrar-fotos-netlify-para-r2.mjs
 *
 * - NETLIFY_TOKEN: Personal access token (User settings → Applications → Personal access tokens).
 * - R2_*: Cloudflare → R2 → Manage API tokens → crie um token com permissão "Object Read & Write".
 * Pode ser executado de novo: objetos que já existem no R2 são ignorados.
 */
import { getStore } from "@netlify/blobs";
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const need = (k) => {
  if (!process.env[k]) throw new Error(`Defina a variável ${k}.`);
  return process.env[k];
};

const store = getStore({ name: "wrap-photos", siteID: need("NETLIFY_SITE_ID"), token: need("NETLIFY_TOKEN"), consistency: "strong" });
const bucket = process.env.R2_BUCKET || "wrap-photos";
const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${need("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: need("R2_ACCESS_KEY_ID"), secretAccessKey: need("R2_SECRET_ACCESS_KEY") },
});

const exists = async (key) => {
  try {
    await r2.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  } catch {
    return false;
  }
};

let copied = 0, skipped = 0, failed = 0;
for await (const page of store.list({ paginate: true })) {
  for (const { key } of page.blobs) {
    try {
      if (await exists(key)) { skipped++; continue; }
      const data = await store.get(key, { type: "arrayBuffer" });
      if (!data) { failed++; console.warn("Sem conteúdo:", key); continue; }
      await r2.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: Buffer.from(data) }));
      copied++;
      if (copied % 25 === 0) console.log(`${copied} fotos copiadas…`);
    } catch (err) {
      failed++;
      console.warn("Falhou:", key, err.message);
    }
  }
}
console.log(`Pronto. Copiadas: ${copied} · já existiam: ${skipped} · falhas: ${failed}`);
