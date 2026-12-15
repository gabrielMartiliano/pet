# Módulo de Agendamentos CEPSI

## Rotas
- `GET /api/agendamentos?de=AAAA-MM-DD&ate=AAAA-MM-DD&status=AGENDADO&paciente=nome`
- `GET /api/agendamentos/:id`
- `POST /api/agendamentos`
- `PATCH /api/agendamentos/:id/remarcar`
- `PATCH /api/agendamentos/:id/status`

Todas exigem sessão válida e uma das funções `COORDENADOR`, `SUPERVISOR` ou `RECEPCAO`.

## Regras
- O agendamento sempre aponta para um encaminhamento/modalidade interna do paciente.
- A equipe vem do encaminhamento; o backend valida se os IDs fazem parte da equipe designada e se os usuários continuam ativos e com a função correta.
- O intervalo deve ser válido, com término posterior ao início e duração máxima de 8 horas.
- Agendamentos `AGENDADO` e `CONFIRMADO` bloqueiam sobreposição de horário de qualquer integrante.
- Remarcações e alterações de status são auditadas.
- Cancelamento exige justificativa.
- Registros encerrados (`REALIZADO`, `FALTA`, `CANCELADO`) não podem ser remarcados.

## Aplicação
1. Faça backup do PostgreSQL.
2. Integre o conteúdo de `backend/prisma/schema.prisma` ao schema atual (arquivo incluído é o schema completo recebido nesta tarefa).
3. Copie `backend/src/agendamentos` para `src/agendamentos`.
4. Adicione `AgendamentosModule` em `src/app.module.ts`.
5. Atualize `proxy.ts` com a rota `/reservas` (o arquivo do pacote já está atualizado).
6. Execute:
   ```bash
   docker compose exec backend npx prisma migrate deploy
   docker compose exec backend npx prisma generate
   docker compose up -d --build backend frontend
   ```
7. Verifique `docker compose logs -f backend frontend`.

## Observação de integridade
Os IDs dos integrantes nas equipes são armazenados em arrays no modelo atual do CEPSI, sem FKs individuais para cada usuário. O serviço valida os usuários e suas funções antes de criar o agendamento. O PostgreSQL não impõe FK para cada elemento desses arrays.
