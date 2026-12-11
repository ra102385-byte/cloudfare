import { handle } from "hono/cloudflare-pages";
import app from "../../server/index.js";

// Cloudflare Pages Functions: atende /api/* (o app Hono já usa basePath("/api")).
export const onRequest = handle(app);
