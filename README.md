# API de Chamados de TI

API REST para chamados de suporte tecnico, com login, perfis e aprovacao de acesso.
A documentacao das rotas fica no Swagger, em `/documentacao/`.

## Tecnologias

Node.js 20+, Express 5, MongoDB com Mongoose, JWT, bcrypt, Helmet, CORS e limite de tentativas no login.

## Como executar

```bash
npm install
cp .env.example .env   # preencha MONGO_URI e JWT_SECRET
npm run seed           # cria logins de teste e chamados de exemplo
npm start
```

Sem MongoDB por perto:

```bash
npm run dev:memoria    # sobe com banco em memoria ja populado
```

## Scripts

| Script | Faz |
|---|---|
| `npm start` | sobe a API |
| `npm run dev` | sobe com recarga automatica |
| `npm run dev:memoria` | sobe com MongoDB em memoria e seed |
| `npm run seed` | cria ou atualiza logins de teste e chamados de exemplo. Pode rodar mais de uma vez |
| `npm run migrar` | completa campos novos em documentos antigos |
| `npm test` | testes de integracao com banco em memoria |

## Logins de teste

| Perfil | Email | Senha |
|---|---|---|
| admin | admin@chamados.dev | Admin@2026 |
| tecnico | tecnico@chamados.dev | Tecnico@2026 |
| usuario | usuario@chamados.dev | Usuario@2026 |
| pendente | pendente@chamados.dev | Pendente@2026 |

O login `pendente` recebe 403 ate um admin aprovar em `PATCH /api/usuarios/:id/aprovar`.

## Deploy no Render

1. Build command `npm install` e start command `npm start`.
2. Variaveis: `MONGO_URI`, `JWT_SECRET`, `NODE_ENV=production`, `CORS_ORIGINS` (ou `*`).
3. Depois do primeiro deploy, rode `npm run migrar` e `npm run seed` uma vez pelo Shell do Render.

## Compatibilidade

As rotas originais continuam com os mesmos caminhos e formatos. O que mudou:

- Todas as rotas de usuarios e chamados pedem `Authorization: Bearer <token>`.
- Usuario ganhou `perfil` e `status`. Chamado ganhou `categoria`, `responsavel`, `comentarios`, `historico` e `dataResolucao`.
- Documentos antigos sao completados por `npm run migrar`. Usuarios antigos contam como aprovados, mas precisam de senha definida por um admin para entrar.
- Atualizacoes agora validam os valores (antes um status invalido era gravado).

## Seguranca

- Senhas com bcrypt, nunca retornadas.
- JWT HS256 com validade de 8h. O usuario e recarregado a cada requisicao, entao bloqueio vale na hora.
- Permissao checada no servidor em toda rota protegida.
- 10 tentativas de login por 15 minutos por IP.
- Busca com regex escapada e corpo limitado a 100kb.
