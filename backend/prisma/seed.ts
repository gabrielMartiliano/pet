import "dotenv/config";

import { AcaoPermissao, ModuloSistema, PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL não foi configurada.");
}

const pool = new Pool({
  connectionString,
});

const adapter = new PrismaPg(pool);

const prisma = new PrismaClient({
  adapter,
});

const ALL_MODULOS = Object.values(ModuloSistema);
const ALL_ACOES = Object.values(AcaoPermissao);

const PERFIS_INICIAIS: Array<{
  nome: string;
  descricao: string;
  permissoes: Array<{ modulo: ModuloSistema; acao: AcaoPermissao }>;
}> = [
  {
    nome: "Administrador",
    descricao:
      "Gerenciamento geral da plataforma, usuários, perfis, permissões e auditoria.",
    permissoes: ALL_MODULOS.flatMap((modulo) =>
      ALL_ACOES.map((acao) => ({ modulo, acao })),
    ),
  },
  {
    nome: "Profissional de Saúde",
    descricao:
      "Acesso às funcionalidades clínicas de pacientes, fila de espera, triagens e atendimentos.",
    permissoes: [
      { modulo: ModuloSistema.PACIENTES, acao: AcaoPermissao.VISUALIZAR },
      { modulo: ModuloSistema.PACIENTES, acao: AcaoPermissao.CRIAR },
      { modulo: ModuloSistema.PACIENTES, acao: AcaoPermissao.EDITAR },
      { modulo: ModuloSistema.FILA_ESPERA, acao: AcaoPermissao.VISUALIZAR },
      { modulo: ModuloSistema.FILA_ESPERA, acao: AcaoPermissao.CRIAR },
      { modulo: ModuloSistema.FILA_ESPERA, acao: AcaoPermissao.EDITAR },
      { modulo: ModuloSistema.TRIAGENS, acao: AcaoPermissao.VISUALIZAR },
      { modulo: ModuloSistema.TRIAGENS, acao: AcaoPermissao.CRIAR },
      { modulo: ModuloSistema.TRIAGENS, acao: AcaoPermissao.EDITAR },
      { modulo: ModuloSistema.ATENDIMENTO, acao: AcaoPermissao.VISUALIZAR },
      { modulo: ModuloSistema.ATENDIMENTO, acao: AcaoPermissao.CRIAR },
      { modulo: ModuloSistema.ATENDIMENTO, acao: AcaoPermissao.EDITAR },
      { modulo: ModuloSistema.RESERVAS, acao: AcaoPermissao.VISUALIZAR },
      { modulo: ModuloSistema.RESERVAS, acao: AcaoPermissao.CRIAR },
      { modulo: ModuloSistema.CONTATO, acao: AcaoPermissao.VISUALIZAR },
      { modulo: ModuloSistema.CONTATO, acao: AcaoPermissao.EDITAR },
    ],
  },
  {
    nome: "Recepção",
    descricao:
      "Gerenciamento cadastral de pacientes, fila de espera, reservas e contatos.",
    permissoes: [
      { modulo: ModuloSistema.PACIENTES, acao: AcaoPermissao.VISUALIZAR },
      { modulo: ModuloSistema.PACIENTES, acao: AcaoPermissao.CRIAR },
      { modulo: ModuloSistema.PACIENTES, acao: AcaoPermissao.EDITAR },
      { modulo: ModuloSistema.FILA_ESPERA, acao: AcaoPermissao.VISUALIZAR },
      { modulo: ModuloSistema.FILA_ESPERA, acao: AcaoPermissao.CRIAR },
      { modulo: ModuloSistema.FILA_ESPERA, acao: AcaoPermissao.EDITAR },
      { modulo: ModuloSistema.RESERVAS, acao: AcaoPermissao.VISUALIZAR },
      { modulo: ModuloSistema.RESERVAS, acao: AcaoPermissao.CRIAR },
      { modulo: ModuloSistema.RESERVAS, acao: AcaoPermissao.EDITAR },
      { modulo: ModuloSistema.CONTATO, acao: AcaoPermissao.VISUALIZAR },
      { modulo: ModuloSistema.CONTATO, acao: AcaoPermissao.CRIAR },
      { modulo: ModuloSistema.CONTATO, acao: AcaoPermissao.EDITAR },
    ],
  },
];

async function upsertPerfil(config: (typeof PERFIS_INICIAIS)[number]) {
  const existing = await prisma.perfil.findUnique({
    where: { nome: config.nome },
    include: { _count: { select: { permissoes: true } } },
  });

  if (existing) {
    if (existing._count.permissoes === 0) {
      await prisma.perfilPermissao.createMany({
        data: config.permissoes.map((item) => ({
          perfilId: existing.id,
          modulo: item.modulo,
          acao: item.acao,
        })),
        skipDuplicates: true,
      });
    }
    return existing;
  }

  return prisma.perfil.create({
    data: {
      nome: config.nome,
      descricao: config.descricao,
      ativo: true,
      permissoes: {
        create: config.permissoes,
      },
    },
  });
}

async function main() {
  const perfisCriados = new Map<string, string>();
  for (const config of PERFIS_INICIAIS) {
    const perfil = await upsertPerfil(config);
    perfisCriados.set(config.nome, perfil.id);
  }

  const adminPerfilId = perfisCriados.get("Administrador") ?? null;

  await prisma.user.upsert({
    where: { email: "gabrielmartiliano2@gmail.com" },
    update: {
      perfilId: adminPerfilId,
    },
    create: {
      nome: "gabriel",
      email: "gabrielmartiliano2@gmail.com",
      password:
        "$2a$12$Q1Yp.OqPLCz/NyFQZJPLse36ibcvAqa68smR7s2u82Uypj3cftB7.",
      accessRole: "ADMIN",
      funcoes: [],
      perfilId: adminPerfilId,
      ativo: true,
    },
  });

  console.log("Perfis iniciais e administrador configurados!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
