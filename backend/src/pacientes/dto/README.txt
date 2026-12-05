DTOs do módulo de pacientes

Copie a pasta "dto" para:
backend/src/pacientes/dto/

A estrutura final deve ser:
backend/src/pacientes/
  dto/
    create-paciente.dto.ts
    query-pacientes.dto.ts
    update-paciente.dto.ts

Dependências necessárias:
- class-validator
- class-transformer
- @nestjs/mapped-types

Se @nestjs/mapped-types não estiver instalado:
docker compose exec backend npm install @nestjs/mapped-types

Depois:
docker compose exec backend npx prisma validate
docker compose exec backend npx prisma generate
docker compose restart backend

Observação:
Os campos dos DTOs devem corresponder aos campos existentes no model Patient do schema.prisma.
Este pacote recria somente os DTOs ausentes; não altera controller, service, schema ou banco de dados.
