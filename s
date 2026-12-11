# PET-Saúde

Sistema de gestão de saúde e atendimento desenvolvido com arquitetura containerizada, utilizando Docker Compose, Next.js, NestJS, Prisma ORM, PostgreSQL e Nginx.

## Tecnologias utilizadas

- **Frontend:** Next.js 16, React 19 e Tailwind CSS.
- **Backend:** NestJS 11 e TypeScript.
- **ORM:** Prisma 7.
- **Banco de dados:** PostgreSQL 15.
- **Proxy reverso:** Nginx.
- **Containerização:** Docker e Docker Compose.
- **Autenticação:** JWT, Passport e cookies HttpOnly.

## Pré-requisitos

No ambiente Linux, é necessário ter instalado:

- Git.
- Docker Engine.
- Docker Compose (plugin).

Verifique as instalações:

```bash
docker --version
docker compose version
git --version
```

## Como executar o projeto

### 1. Clonar o repositório

```bash
git clone https://github.com/gabrielMartiliano/pet.git
cd pet
```

### 2. Configurar as variáveis de ambiente

Copie o arquivo de exemplo:

```bash
cp .env_exemplo .env
```

Configure as variáveis de acordo com seu ambiente:

```env
# PostgreSQL
POSTGRES_USER=Usuario
POSTGRES_PASSWORD=SuaSenha
POSTGRES_DB=PET_db

# Backend - Prisma e NestJS
DATABASE_URL="postgresql://Usuario:SuaSenha@db:5432/PET_db?schema=public"

PORT=3000
NODE_ENV=development

# Gere uma chave forte para o JWT.
JWT_SECRET=

# Frontend - Next.js
NEXT_PUBLIC_BACKEND_URL=http://localhost:8080/api
```

Gere uma chave JWT segura com:

```bash
openssl rand -base64 48
```

Copie o resultado para `JWT_SECRET` no arquivo `.env`.

**Importante:** não compartilhe o arquivo `.env` nem envie suas credenciais para o GitHub.

### 3. Construir e iniciar os containers

Na raiz do projeto:

```bash
docker compose up -d --build
```

O comando inicia os seguintes serviços:

- PostgreSQL;
- Backend NestJS;
- Frontend Next.js;
- Nginx.

Verifique o estado dos containers:

```bash
docker compose ps
```

### 4. Executar as migrações do banco

Após iniciar os serviços:

```bash
docker compose exec backend npx prisma migrate dev
```

Para gerar o Prisma Client, quando necessário:

```bash
docker compose exec backend npx prisma generate
```

### 5. Popular o banco de dados

Caso exista um seed configurado:

```bash
docker compose exec backend npx prisma db seed
```

## Endereços de acesso

A aplicação utiliza o Nginx como ponto de entrada, centralizando o acesso ao frontend e à API.

| Serviço | Endereço |
|---|---|
| Aplicação | http://localhost:8080 |
| Frontend | http://localhost:8080 |
| API Backend | http://localhost:8080/api |
| PostgreSQL | localhost:5432 |
| Prisma Studio | http://localhost:5555 |

O Nginx encaminha as requisições:

- `/api/` → Backend NestJS.
- Demais caminhos → Frontend Next.js.

## Autenticação e controle de acesso

O sistema utiliza autenticação baseada em JWT com armazenamento do token em cookie HttpOnly.

### Fluxo de autenticação

1. O usuário informa e-mail e senha na página de login.
2. O frontend envia os dados para `POST /api/auth/login`.
3. O backend valida as credenciais.
4. Após autenticação, o backend gera um JWT.
5. O token é armazenado em um cookie HttpOnly.
6. As requisições seguintes utilizam o cookie para autenticação.

### Proteção do frontend

O Next.js utiliza `proxy.ts` para controlar a navegação nas páginas protegidas.

O Proxy verifica a existência do cookie de sessão e redireciona usuários sem sessão para `/login`.

**Observação:** o Proxy realiza uma verificação de navegação. A validação efetiva do JWT deve acontecer no backend.

### Proteção do backend

O NestJS utiliza:

- **JwtAuthGuard:** valida a autenticação do usuário.
- **RolesGuard:** verifica as permissões do perfil.
- **@Roles():** define quais perfis podem acessar determinada rota.

Os guards devem ser aplicados aos controllers e endpoints que exigem autenticação ou permissões específicas.

## Gerenciamento do banco de dados

### Abrir o Prisma Studio

```bash
docker compose exec backend npx prisma studio --port 5555 --browser none
```

Acesse:

http://localhost:5555

### Executar migrações

```bash
docker compose exec backend npx prisma migrate dev
```

### Popular o banco

```bash
docker compose exec backend npx prisma db seed
```

### Resetar o banco de dados

```bash
docker compose exec backend npx prisma migrate reset
```

**Atenção:** o reset remove os dados existentes do banco.

## Logs e manutenção

### Visualizar os logs de todos os serviços

```bash
docker compose logs -f
```

### Visualizar somente os logs do backend

```bash
docker compose logs -f backend
```

### Visualizar somente os logs do frontend

```bash
docker compose logs -f frontend
```

### Visualizar somente os logs do Nginx

```bash
docker compose logs -f nginx
```

### Reiniciar um serviço

```bash
docker compose restart backend
```

Também é possível reiniciar o frontend:

```bash
docker compose restart frontend
```

### Reconstruir os containers

```bash
docker compose up -d --build
```

### Acessar o terminal do backend

```bash
docker compose exec backend sh
```

## Encerramento da aplicação

### Parar os containers mantendo os dados

```bash
docker compose down
```

### Parar os containers e remover os volumes

```bash
docker compose down -v
```

**Atenção:** o segundo comando apaga os volumes do Docker, incluindo os dados persistidos do PostgreSQL.

## Estrutura geral da aplicação

```text
PET/
├── backend/
│   ├── prisma/
│   └── src/
│       ├── auth/
│       ├── pacientes/
│       ├── fila-espera/
│       └── app.module.ts
│
├── frontend/
│   └── src/
│       └── app/
│
├── nginx/
├── docker-compose.yml
├── .env_exemplo
└── README.md
```

A estrutura acima representa a organização geral; os nomes das pastas podem variar conforme a implementação atual.

## Versionamento

O projeto utiliza Git para controle de versão.

Exemplo de criação de commit:

```bash
git add .
git commit -m "feat(auth): implementa autenticacao e controle de acesso"
```

Para enviar as alterações ao repositório remoto:

```bash
git push origin main
```