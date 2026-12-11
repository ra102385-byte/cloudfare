# Grupo Revest — Marketing, estoque e calendário

Controle do estado da plotagem (adesivação) dos veículos da frota, inventário (materiais, brindes, ferramentas…), vistorias, retirada por QR Code e calendário de marketing. Detalhes de regras de negócio e decisões de implementação em `AGENTS.md`.

## Tecnologias

- **Frontend:** React 19 + Vite + TypeScript, CSS próprio, ícones `lucide-react`
- **API:** Hono rodando como **Cloudflare Pages Functions** (`functions/api/[[route]].ts` → `server/index.ts`, rotas `/api/*`)
- **Banco:** Postgres (Neon) com Drizzle ORM (`db/schema.ts`), acessado por HTTP (`@neondatabase/serverless`)
- **Fotos:** Cloudflare R2 (bucket `wrap-photos`, binding `PHOTOS`)
- **Miniaturas:** opcional, via Cloudflare Image Transformations (veja abaixo)

## Publicar no Cloudflare Pages

### 1. Banco de dados (Neon)

1. Crie um projeto gratuito em https://neon.tech (região `sa-east-1` / São Paulo, se disponível) e copie a *connection string* (`postgresql://…?sslmode=require`).
2. Aplique as migrações (cria as tabelas e o usuário `admin` / `123456`):

   ```bash
   npm install
   DATABASE_URL="postgresql://…" npm run db:migrate
   ```

### 2. Fotos (R2)

```bash
npx wrangler login
npx wrangler r2 bucket create wrap-photos
```

### 3. Projeto no Pages

**Opção A — conectar ao Git (recomendado):** Cloudflare → *Workers & Pages* → *Create* → *Pages* → *Connect to Git*.

- Build command: `npm run build`
- Build output directory: `dist`
- Variável de ambiente de build: `NODE_VERSION = 24`

**Opção B — envio direto pela linha de comando:** `npm run deploy` (cria o projeto `plotagem-frota` na primeira vez).

O arquivo `wrangler.toml` já declara o binding do R2, o flag `nodejs_compat` e a data de compatibilidade.

### 4. Segredos

```bash
npx wrangler pages secret put DATABASE_URL --project-name plotagem-frota
# opcionais:
npx wrangler pages secret put SESSION_SECRET --project-name plotagem-frota
npx wrangler pages secret put ADMIN_USER --project-name plotagem-frota
npx wrangler pages secret put ADMIN_PASSWORD --project-name plotagem-frota
```

(ou em *Settings → Variables and Secrets* do projeto, escolhendo o tipo *Secret*). Depois do primeiro acesso, troque o admin padrão em **Usuários**.

### Miniaturas otimizadas (opcional)

Por padrão as telas carregam a foto original (o navegador já a reduz para no máx. 1920 px ao enviar). Com **domínio próprio** no Cloudflare dá para ligar *Images → Transformations* na zona e definir `VITE_CF_IMAGES=true` como variável de build: as listas passam a usar `/cdn-cgi/image/…` (equivalente ao Image CDN do Netlify). Não funciona em `*.pages.dev`.

## Migrando do Netlify (dados existentes)

- **Banco:** `pg_dump --no-owner --no-privileges "<URL do banco no Netlify/Neon>" | psql "<DATABASE_URL novo>"` (copia esquema e dados; neste caso **não** rode `db:migrate`).
- **Fotos:** `scripts/migrar-fotos-netlify-para-r2.mjs` (instruções no cabeçalho do arquivo) copia o store `wrap-photos` para o R2 mantendo as mesmas chaves.
- Senhas antigas (scrypt) continuam valendo: no primeiro login de cada usuário o hash é trocado automaticamente por PBKDF2.

## Rodando localmente

Requer Node.js 22+ (recomendado 24).

```bash
npm install
cp .dev.vars.example .dev.vars   # preencha DATABASE_URL
npm run dev                      # http://localhost:8788  (Vite + Functions + R2 local simulado)
```

O R2 local é simulado pelo Wrangler (arquivos em `.wrangler/`), então fotos enviadas em desenvolvimento não vão para o bucket real. Outros comandos: `npm run typecheck`, `npm run preview` (build + Pages local).

## Banco de dados

Tabelas: `vehicles`, `inspections`, `photos` (plotagens); `material_inspections`, `material_inspection_photos` (vistorias de Comunicação visual); `materials` (todas as abas de inventário, coluna `section`), `material_photos`, `stock_movements`; `users`, `app_settings` (login); `activity_types`, `activities`, `audit_log` (calendário).

Após mudar `db/schema.ts`:

```bash
npx drizzle-kit generate --name <descricao_da_mudanca>
DATABASE_URL="postgresql://…" npm run db:migrate
```

As migrações ficam em `db/migrations/`. **Diferente do Netlify, elas não rodam sozinhas no deploy:** aplique-as com `npm run db:migrate` antes de publicar uma versão que dependa delas.

## Segurança

- Senhas guardadas com hash PBKDF2-SHA256; a sessão é um cookie assinado (HttpOnly) válido por 30 dias. O segredo de assinatura é gerado automaticamente e guardado no banco; se preferir, defina `SESSION_SECRET`.
- As **fotos** têm URL direta (`/api/photos/:id`, etc.) sem login, para que as miniaturas possam ser buscadas sem cookie. Os dados em si (cadastros, calendário, histórico) exigem login.
- O limite de tentativas de login é por instância (melhor esforço). Para algo mais forte, use *Rate limiting rules* do Cloudflare em `/api/auth/login`.
