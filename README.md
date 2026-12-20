# Débita+ 2.1

Controle de dívidas, score de crédito pelo CPF e orçamento — PWA para Android e iOS, hospedado no Cloudflare em **debitaplus.israias.com**.

## O que tem

| Área | Recursos |
|---|---|
| Acesso | Cadastro e login com e-mail e senha · **Face ID / Touch ID / digital (passkeys) a cada abertura do app** · bloqueio automático ao sair do app (15 s) · desbloqueio por senha como alternativa · sair de todos os aparelhos |
| Dívidas | Única, parcelada, mensal fixa e anual · parcelas já pagas · juros ao mês · credor · pagar parcela com 1 toque · **desfazer pagamento** · encerrar cobrança fixa · busca e filtros · histórico por dívida |
| Início | Quanto falta pagar no mês · próximos vencimentos com "Pagar" · próximo passo sugerido · score e saúde financeira |
| Plano | Previsão de 6 meses · renda e % comprometido · ordem de quitação (maior juros ou menor saldo) · simulador "e se eu pagar R$ X a mais?" · **exportar vencimentos para o Calendário** (com lembrete na véspera) · exportar planilha CSV |
| Score | Vínculo do CPF com consentimento LGPD · medidor 0–1000 com faixas Serasa · histórico · uma consulta por dia · desvincular apaga CPF e histórico |
| Gamificação | XP, 6 níveis, sequência de pagamentos em dia, 10 conquistas, confete e animação ao subir de nível |
| Assistente | Chat com IA (Claude) que responde com base nas dívidas do usuário |

## Novidades da 2.1

- **Site público para SEO em `/`** (o app fica em `/app`): página inicial com calculadora de dívidas, 6 guias, privacidade e termos. Também gera `sitemap.xml`, `robots.txt` (buscadores e IAs liberados), `llms.txt` e `llms-full.txt`, além de JSON-LD (WebApplication, FAQPage, Article, BreadcrumbList).
- **Confirmação de e-mail**: no cadastro, a conta só é liberada pelo link enviado ao e-mail. Tentar entrar antes disso mostra uma tela de erro com opção de reenviar.
- **Códigos com prazo de 5 minutos** para tudo: link de confirmação, código de 6 dígitos para redefinir a senha ("Esqueci minha senha") e código para excluir a conta. São no máximo 5 tentativas, e o banco guarda só o HMAC.
- **Senhas com pimenta**: PBKDF2 com sal e, por cima, um HMAC com o segredo `PASSWORD_PEPPER`. Hashes antigos são atualizados no próximo login.
- **Atualizações do app**: o aviso "Nova versão disponível" atualiza com animação; em Perfil → Aplicativo há "Verificar atualizações".
- **Notificações push** (Web Push/VAPID, sem dependências): lembrete às 8h para contas que vencem hoje, amanhã ou em 3 dias, ou que estão atrasadas.
- **Instalação guiada** para Android, iPhone (Safari), navegadores de outros apps (Instagram, WhatsApp) e computador. O manifest inclui capturas de tela, o que dá a janela de instalação completa no Android.
- **Layout responsivo**: barra inferior no celular, trilho de ícones no tablet e barra lateral com colunas no computador.
- **Páginas de erro próprias** (404, 500 e erro inesperado no app) com status HTTP correto, cabeçalhos de segurança (CSP, HSTS) e redirecionamento dos endereços antigos.

## Arquitetura

```
src/       App React 19 + Vite 8 + Tailwind 4 + Motion (PWA instalável)
worker/    API em Cloudflare Workers (Hono) — serve também os arquivos do app
shared/    Regras de negócio usadas pelo app e pela API (cálculos em centavos)
migrations Banco Cloudflare D1 (SQLite)
brand/     Logos e ícones em SVG — `npm run icons` gera os PNGs e o banner
```

Um único Worker serve o app e a API no mesmo domínio: sem CORS, cookies `SameSite=Strict`.

### Segurança

- **Biometria de verdade**: passkeys WebAuthn verificadas no servidor (`@simplewebauthn/server`). A biometria nunca sai do aparelho.
- **Pedir biometria toda vez**: o cookie de sessão (httpOnly, 30 dias) só identifica o aparelho. Para ler ou alterar dados, a API exige um token de desbloqueio de 15 min, guardado **apenas na memória**. Fechar ou reabrir o app, ou deixá-lo em segundo plano por mais de 15 s, apaga o token e mostra a tela de bloqueio.
- Senhas com PBKDF2-SHA256 (100 mil iterações, o limite do Workers) e salt por usuário. O login leva o mesmo tempo com ou sem conta (não revela quais e-mails existem) e tem limite de tentativas.
- CPF criptografado com AES-256-GCM. A unicidade usa um HMAC, então o CPF em texto nunca fica no banco. Cada CPF só pode estar em uma conta, e o nome do titular informado pelo bureau precisa bater com o da conta.
- Limite de requisições em login, desbloqueio, cadastro, CPF, score e IA. Checagem de `Origin` nas requisições que alteram dados. O service worker nunca guarda respostas da API em cache.
- Pagamento protegido contra toque duplo (atualização condicional). O CSV exportado vem protegido contra injeção de fórmulas.

## Score Serasa — importante

A Serasa Experian **não oferece API pública e gratuita** de score de pessoa física. O acesso é B2B, com contrato no portal de desenvolvedores da Serasa Experian, que entrega `client_id`, `client_secret` e as URLs de autenticação e de consulta.

O adaptador em `worker/src/lib/score.ts` já faz o fluxo OAuth2 `client_credentials` e a consulta. Com o contrato em mãos:

1. Configure `SERASA_AUTH_URL` e `SERASA_SCORE_URL` em `wrangler.jsonc` (use `{cpf}` na URL, onde o CPF entra).
2. Configure os segredos: `wrangler secret put SERASA_CLIENT_ID` e `wrangler secret put SERASA_CLIENT_SECRET`.
3. Se o layout da resposta do seu produto for diferente, ajuste `parseScore()`.

Enquanto o provedor não está configurado, o app deixa o usuário vincular o CPF e mostra "aguardando liberação". **Nenhum score é inventado.** Para usar outro bureau ou um agregador autorizado, implemente `ScoreProvider` no mesmo arquivo.

## Rodar localmente

```bash
npm install
cp .dev.vars.example .dev.vars   # preencha SESSION_SECRET e CPF_ENC_KEY (openssl rand -base64 32)
npm run db:migrate:local
npm run preview                  # build + Worker local em http://localhost:8787
```

As passkeys funcionam em `localhost`. Para testar no celular, use o deploy (o WebAuthn exige HTTPS).

## Deploy no Cloudflare (debitaplus.israias.com)

Pré-requisito: o domínio `israias.com` já está na sua conta Cloudflare.

```bash
npx wrangler login
```

```bash
npx wrangler d1 create debitaplus
```

Copie o `database_id` exibido para `wrangler.jsonc` (no lugar de `REPLACE_WITH_D1_DATABASE_ID`). Depois:

```bash
npm run db:migrate:remote
```

```bash
openssl rand -base64 32 | npx wrangler secret put SESSION_SECRET
```

```bash
openssl rand -base64 32 | npx wrangler secret put CPF_ENC_KEY
```

```bash
npx wrangler secret put ANTHROPIC_API_KEY
```

```bash
npm run deploy
```

O `routes` com `custom_domain: true` em `wrangler.jsonc` cria o DNS e o certificado de `debitaplus.israias.com` automaticamente.

> **Guarde o `CPF_ENC_KEY`.** Se ele for trocado, os CPFs já salvos não poderão ser lidos (o usuário precisará vincular de novo).

### E-mail transacional (obrigatório para cadastros)

O app envia e-mails pelo [Resend](https://resend.com), que tem plano grátis.

1. Crie a conta e adicione o domínio `debitaplus.israias.com` em **Domains**.
2. Copie os registros DNS que o Resend mostrar (SPF/DKIM) para a zona `israias.com` na Cloudflare.
3. Crie uma API key e salve-a como segredo do Worker. Pode ser pelo painel (Workers → debitaplus → Settings → Variables and Secrets → `RESEND_API_KEY`) ou por este comando:
   ```bash
   npx wrangler secret put RESEND_API_KEY -c wrangler.embedded.jsonc
   ```

O remetente padrão é `Débita+ <nao-responda@debitaplus.israias.com>` (variável `EMAIL_FROM`). Sem a chave, o cadastro responde "Não conseguimos enviar o e-mail agora".

### Outros segredos da 2.1

- `PASSWORD_PEPPER`: gere com `openssl rand -base64 32`. **Nunca troque depois de ir para produção**, porque as senhas deixariam de conferir.
- `VAPID_PRIVATE_JWK`: gere com `npm run vapid`. A chave pública vai em `VAPID_PUBLIC_KEY` no `wrangler.jsonc`.
- Opcionais no build: `SITE_CONTACT_EMAIL` (contato nas páginas legais e no `security.txt`; padrão `contato@israias.com`), `GOOGLE_SITE_VERIFICATION` e `BING_SITE_VERIFICATION` (meta tags de verificação).

### Instalar no celular

- **iPhone (Safari)**: Compartilhar → Adicionar à Tela de Início.
- **Android (Chrome)**: menu → Instalar app.

## Scripts

| Comando | O que faz |
|---|---|
| `npm run preview` | Build e Worker local com D1 local |
| `npm run deploy` | Build e publica no Cloudflare |
| `npm run icons` | Regenera ícones, favicon e banner a partir de `brand/` |
| `npm run typecheck` | Checagem de tipos do app e da API |
