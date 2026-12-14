"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PermissionGuard } from "@/components/auth/permission-guard";
import {
  Search,
  Plus,
  Pencil,
  Archive,
  ArchiveRestore,
  Eye,
  RefreshCw,
  X,
  Save,
  UserRound,
  MapPin,
  ClipboardList,
  ClipboardCheck,
  Users,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

type Patient = {
  id: string | number;
  nomeCompleto?: string;
  nomeSocial?: string;
  cpf?: string;
  rg?: string;
  dataNascimento?: string;
  genero?: string;
  telefoneCelular?: string;
  email?: string;
  perfilSocial?: string;
  racaEtnia?: string;
  estadoCivil?: string;
  escolaridade?: string;
  numeroFilhos?: number | string;
  nomeResponsavel?: string;
  telefoneResponsavel?: string;
  contatoRedeApoio?: string;
  envioDocumentos?: string;
  cep?: string;
  logradouro?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade?: string;
  estado?: string;
  demanda?: string;
  descricaoQueixa?: string;
  tipoAtendimento?: string;
  necessidadesEspecificas?: string;
  dataAdmissao?: string;
  disponibilidadeHorario?: string;
  status?: string;
  arquivadoEm?: string | null;
  motivoArquivamento?: string | null;
};

type PatientForm = Omit<Patient, "id" | "status">;
type FormErrors = Partial<Record<keyof PatientForm, string>>;

const STATUS_OPTIONS = [
  { value: "CADASTRADO", label: "Cadastrado — ainda não entrou na fila" },
  { value: "AGUARDANDO_TRIAGEM", label: "Aguardando triagem" },
  { value: "AGUARDANDO_VAGA", label: "Aguardando vaga no CEPSI" },
  { value: "AGUARDANDO_ATENDIMENTO", label: "Equipe definida — aguardando agendamento" },
  { value: "EM_ATENDIMENTO", label: "Em atendimento" },
  { value: "ENCAMINHADO_OUTRO_SERVICO", label: "Encaminhado a outro serviço" },
  { value: "DESISTIU", label: "Desistiu" },
  { value: "FINALIZADO", label: "Finalizado" },
  { value: "CANCELADO", label: "Cancelado" },
] as const;

const ACTIVE_FLOW_STATUSES = [
  "AGUARDANDO_TRIAGEM",
  "TRIAGEM_REALIZADA",
  "AGUARDANDO_VAGA",
  "AGUARDANDO_ATENDIMENTO",
  "EM_ATENDIMENTO",
] as const;

function onlyDigits(value: string) {
  return value.replace(/\D/g, "");
}

function formatCpf(value: string) {
  return onlyDigits(value)
    .slice(0, 11)
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

function isValidCpf(value: string) {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(cpf[i]) * (10 - i);
  let digit = (sum * 10) % 11;
  if (digit === 10) digit = 0;
  if (digit !== Number(cpf[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) sum += Number(cpf[i]) * (11 - i);
  digit = (sum * 10) % 11;
  if (digit === 10) digit = 0;
  return digit === Number(cpf[10]);
}

function validateField(name: keyof PatientForm, value: string): string {
  const clean = value.trim();

  if (name === "nomeCompleto" && !clean) return "Informe o nome completo.";
  if (name === "cpf") {
    if (!clean) return "O CPF é obrigatório.";
    if (!isValidCpf(clean)) return "Informe um CPF válido.";
  }
  if (name === "dataNascimento") {
    if (!clean) return "A data de nascimento é obrigatória.";
    const date = new Date(`${clean}T00:00:00`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(clean) ||
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== clean
    ) {
      return "Informe uma data válida.";
    }
    if (date > new Date(new Date().toDateString())) {
      return "A data de nascimento não pode ser futura.";
    }
  }
  if (name === "numeroFilhos" && clean && (!Number.isInteger(Number(clean)) || Number(clean) < 0)) {
    return "Informe uma quantidade inteira igual ou maior que zero.";
  }
  if (name === "email" && clean && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    return "Informe um e-mail válido.";
  }
  if (
    (name === "telefoneCelular" || name === "telefoneResponsavel") &&
    clean &&
    ![10, 11].includes(onlyDigits(clean).length)
  ) {
    return "Informe um telefone com DDD.";
  }
  if (name === "cep" && clean && onlyDigits(clean).length !== 8) {
    return "O CEP deve conter 8 números.";
  }
  return "";
}

const API_URL = process.env.NEXT_PUBLIC_BACKEND_URL;

const emptyForm: PatientForm = {
  nomeCompleto: "",
  nomeSocial: "",
  cpf: "",
  rg: "",
  dataNascimento: "",
  genero: "",
  telefoneCelular: "",
  email: "",
  perfilSocial: "",
  racaEtnia: "",
  estadoCivil: "",
  escolaridade: "",
  numeroFilhos: "",
  nomeResponsavel: "",
  telefoneResponsavel: "",
  contatoRedeApoio: "",
  envioDocumentos: "",
  cep: "",
  logradouro: "",
  numero: "",
  complemento: "",
  bairro: "",
  cidade: "",
  estado: "",
  demanda: "",
  descricaoQueixa: "",
  tipoAtendimento: "",
  necessidadesEspecificas: "",
  dataAdmissao: "",
  disponibilidadeHorario: "",
};

async function readResponse(response: Response) {
  const text = await response.text();
  const body = text ? JSON.parse(text) : null;

  if (!response.ok) {
    const message = Array.isArray(body?.message)
      ? body.message.join(", ")
      : body?.message;
    throw new Error(message || `Erro na requisição (${response.status}).`);
  }

  return body;
}

function toInputDate(value?: string) {
  if (!value) return "";
  return value.slice(0, 10);
}

function formatDate(value?: string) {
  if (!value) return "—";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("pt-BR");
}

function Field({
  label,
  name,
  value,
  onChange,
  placeholder,
  type = "text",
  min,
  options,
  optionLabels,
  error,
}: {
  label: string;
  name: keyof PatientForm;
  value: string;
  onChange: (name: keyof PatientForm, value: string) => void;
  placeholder?: string;
  type?: string;
  min?: number;
  options?: string[];
  optionLabels?: { value: string; label: string }[];
  error?: string;
}) {
  const control = `mt-1 h-10 w-full rounded-lg border bg-white px-3 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:ring-2 ${
    error
      ? "border-red-400 focus:border-red-500 focus:ring-red-100"
      : "border-slate-200 focus:border-sky-600 focus:ring-sky-100"
  }`;

  return (
    <label className="block min-w-0 text-xs font-semibold text-slate-600">
      {label}
      {options || optionLabels ? (
        <select
          name={name}
          value={value}
          onChange={(event) => onChange(name, event.target.value)}
          className={control}
        >
          <option value="">Selecione</option>
          {(
            optionLabels ||
            options?.map((option) => ({ value: option, label: option })) ||
            []
          ).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          name={name}
          type={type}
          min={min}
          value={value}
          onChange={(event) => onChange(name, event.target.value)}
          placeholder={placeholder}
          className={control}
        />
      )}
      {error && (
        <span className="mt-1 block text-[11px] font-medium text-red-600">
          {error}
        </span>
      )}
    </label>
  );
}

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2 border-b border-amber-400 pb-2 text-sm font-semibold text-amber-700">
        {icon}
        {title}
      </div>
      {children}
    </section>
  );
}

function PacientesContent() {
  const { hasPermission } = useAuth();
  const canCreate = hasPermission("PACIENTES", "CRIAR");
  const canEdit = hasPermission("PACIENTES", "EDITAR");
  const canArchive = hasPermission("PACIENTES", "EXCLUIR");
  const canQueueCreate = hasPermission("FILA_ESPERA", "CRIAR");

  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Patient | null>(null);
  const [viewing, setViewing] = useState<Patient | null>(null);
  const [form, setForm] = useState<PatientForm>(emptyForm);
  const [formErrors, setFormErrors] = useState<FormErrors>({});
  const [cepLoading, setCepLoading] = useState(false);
  const [cepMessage, setCepMessage] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const request = useCallback(async (path: string, init?: RequestInit) => {
    if (!API_URL) {
      throw new Error("NEXT_PUBLIC_BACKEND_URL não foi configurada.");
    }

    const response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...init?.headers,
      },
      credentials: "include",
    });

    return readResponse(response);
  }, []);

  const loadPatients = useCallback(async () => {
    try {
      setError("");
      setLoading(true);
      const endpoint = showArchived
        ? "/pacientes/arquivados?limit=100"
        : "/pacientes?limit=100";
      const result = await request(endpoint);
      const rows = Array.isArray(result)
        ? result
        : Array.isArray(result?.data)
          ? result.data
          : [];
      setPatients(rows);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível carregar os pacientes."
      );
    } finally {
      setLoading(false);
    }
  }, [request, showArchived]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void loadPatients();
    });
    return () => {
      cancelled = true;
    };
  }, [loadPatients]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return patients;

    return patients.filter((patient) =>
      [
        patient.nomeCompleto,
        patient.nomeSocial,
        patient.cpf,
        patient.telefoneCelular,
        patient.email,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term))
    );
  }, [patients, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visiblePatients = filtered.slice(
    (page - 1) * pageSize,
    page * pageSize
  );

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setFormErrors({});
    setModalOpen(true);
  }

  function openEdit(patient: Patient) {
    setEditing(patient);
    const nextForm: PatientForm = { ...emptyForm };

    (Object.keys(emptyForm) as (keyof PatientForm)[]).forEach((key) => {
      const value = patient[key];
      nextForm[key] =
        key === "dataNascimento" || key === "dataAdmissao"
          ? toInputDate(value ? String(value) : "")
          : value == null
            ? ""
            : String(value);
    });

    setForm(nextForm);
    setFormErrors({});
    setModalOpen(true);
  }

  async function buscarCep(cep: string) {
    const digits = onlyDigits(cep);
    if (digits.length !== 8) return;

    setCepLoading(true);
    setCepMessage("");
    try {
      const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      if (!response.ok) throw new Error("Não foi possível consultar o CEP.");
      const data = await response.json();
      if (data.erro) {
        setCepMessage("CEP não encontrado. Confira os números informados.");
        return;
      }

      setForm((current) => ({
        ...current,
        logradouro: data.logradouro || current.logradouro,
        bairro: data.bairro || current.bairro,
        cidade: data.localidade || current.cidade,
        estado: data.uf || current.estado,
      }));
      setCepMessage("Endereço preenchido automaticamente. Confira os dados.");
    } catch (err) {
      setCepMessage(
        err instanceof Error ? err.message : "Erro ao consultar o CEP."
      );
    } finally {
      setCepLoading(false);
    }
  }

  function updateField(name: keyof PatientForm, value: string) {
    const nextValue =
      name === "cpf"
        ? formatCpf(value)
        : name === "cep"
          ? onlyDigits(value).slice(0, 8).replace(/^(\d{5})(\d)/, "$1-$2")
          : value;
    setForm((current) => ({ ...current, [name]: nextValue }));
    setFormErrors((current) => ({
      ...current,
      [name]: validateField(name, nextValue) || undefined,
    }));

    if (name === "cep") {
      setCepMessage("");
      if (onlyDigits(nextValue).length === 8) void buscarCep(nextValue);
    }
  }

  function validateForm(values: PatientForm): FormErrors {
    const fields: (keyof PatientForm)[] = [
      "nomeCompleto",
      "cpf",
      "dataNascimento",
      "email",
      "telefoneCelular",
      "telefoneResponsavel",
      "cep",
    ];
    const nextErrors: FormErrors = {};
    fields.forEach((field) => {
      const message = validateField(field, String(values[field] ?? ""));
      if (message) nextErrors[field] = message;
    });
    return nextErrors;
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const validationErrors = validateForm(form);
    setFormErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      setError("Corrija os campos destacados antes de salvar.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const payload: Record<string, unknown> = Object.fromEntries(
        Object.entries(form).map(([key, value]) => {
          if (typeof value !== "string") return [key, value];
          const clean = value.trim();
          if (!clean) return [key, undefined];
          if (key === "cpf") return [key, onlyDigits(clean)];
          if (key === "numeroFilhos") return [key, Number(clean)];
          if (key === "dataNascimento" || key === "dataAdmissao") {
            return [key, new Date(`${clean}T00:00:00.000Z`).toISOString()];
          }
          return [key, clean];
        })
      );

      // A situação operacional não é editável no cadastro; o backend define CADASTRADO.
      delete payload.status;

      if (editing) {
        await request(`/pacientes/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await request("/pacientes", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      setModalOpen(false);
      setEditing(null);
      setForm(emptyForm);
      setFormErrors({});
      await loadPatients();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive(patient: Patient) {
    const confirmed = window.confirm(
      `Arquivar ${patient.nomeCompleto || "este paciente"}?\n\nO cadastro sairá da lista ativa, mas os dados e históricos serão preservados. Se houver processo ativo na fila, será necessário concluí-lo, cancelá-lo ou encaminhá-lo antes.`,
    );
    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");
      await request(`/pacientes/${patient.id}/arquivar`, {
        method: "PATCH",
        body: JSON.stringify({ motivo: "Arquivado pela gestão do CEPSI." }),
      });
      setSuccess(`${patient.nomeCompleto || "Paciente"} arquivado. O histórico foi preservado.`);
      if (viewing?.id === patient.id) setViewing(null);
      await loadPatients();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível arquivar o paciente.");
    }
  }

  async function handleRestore(patient: Patient) {
    const confirmed = window.confirm(
      `Restaurar ${patient.nomeCompleto || "este paciente"}?\n\nO cadastro voltará à lista ativa. O histórico anterior será mantido.`,
    );
    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");
      await request(`/pacientes/${patient.id}/restaurar`, { method: "PATCH" });
      setSuccess(`${patient.nomeCompleto || "Paciente"} restaurado com sucesso.`);
      if (viewing?.id === patient.id) setViewing(null);
      await loadPatients();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível restaurar o paciente.");
    }
  }

  async function handleSendToTriage(patient: Patient) {
    if (patient.arquivadoEm) {
      setError("Restaure o cadastro antes de incluí-lo na fila de triagem.");
      return;
    }
    const confirmed = window.confirm(
      `Deseja incluir ${patient.nomeCompleto || "este paciente"} na fila para triagem?`
    );
    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");
      const today = new Date();
      today.setHours(12, 0, 0, 0);
      await request("/fila-espera", {
        method: "POST",
        body: JSON.stringify({
          pacienteId: String(patient.id),
          dataEntrada: today.toISOString(),
          observacao: "Entrada na fila iniciada a partir do cadastro de pacientes.",
        }),
      });
      setSuccess(`${patient.nomeCompleto || "Paciente"} incluído na fila de triagem.`);
      await loadPatients();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Não foi possível incluir o paciente na fila."
      );
    }
  }

  const inputRows = (
    <>
      <Section title="1. Dados pessoais" icon={<UserRound size={17} />}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-12">
          <div className="xl:col-span-3">
            <Field
              label="Nome completo *"
              name="nomeCompleto"
              value={form.nomeCompleto || ""}
              onChange={updateField}
              placeholder="Nome completo do paciente"
              error={formErrors.nomeCompleto}
            />
          </div>
          <div className="xl:col-span-3">
            <Field
              label="Nome social"
              name="nomeSocial"
              value={form.nomeSocial || ""}
              onChange={updateField}
              placeholder="Nome social"
            />
          </div>
          <div className="xl:col-span-3">
            <Field
              label="CPF *"
              name="cpf"
              value={form.cpf || ""}
              onChange={updateField}
              placeholder="000.000.000-00"
              error={formErrors.cpf}
            />
          </div>
          <div className="xl:col-span-3">
            <Field
              label="RG"
              name="rg"
              value={form.rg || ""}
              onChange={updateField}
              placeholder="Número do RG"
            />
          </div>
          <div className="xl:col-span-3">
            <Field
              label="Data de nascimento *"
              name="dataNascimento"
              type="date"
              value={form.dataNascimento || ""}
              onChange={updateField}
              error={formErrors.dataNascimento}
            />
          </div>
          <div className="xl:col-span-2">
            <Field
              label="Gênero"
              name="genero"
              value={form.genero || ""}
              onChange={updateField}
              options={["Feminino", "Masculino", "Outro", "Não informado"]}
            />
          </div>
          <div className="xl:col-span-3">
            <Field
              label="Telefone celular"
              name="telefoneCelular"
              value={form.telefoneCelular || ""}
              onChange={updateField}
              placeholder="(00) 00000-0000"
              error={formErrors.telefoneCelular}
            />
          </div>
          <div className="xl:col-span-4">
            <Field
              label="E-mail"
              name="email"
              type="email"
              value={form.email || ""}
              onChange={updateField}
              placeholder="email@exemplo.com"
              error={formErrors.email}
            />
          </div>
          <div className="xl:col-span-2">
            <Field
              label="Perfil social"
              name="perfilSocial"
              value={form.perfilSocial || ""}
              onChange={updateField}
              options={["Baixa renda", "Vulnerabilidade", "Outros"]}
            />
          </div>
          <div className="xl:col-span-2">
            <Field
              label="Raça/etnia"
              name="racaEtnia"
              value={form.racaEtnia || ""}
              onChange={updateField}
              options={[
                "Branca",
                "Preta",
                "Parda",
                "Amarela",
                "Indígena",
                "Não informado",
              ]}
            />
          </div>
          <div className="xl:col-span-3">
            <Field
              label="Estado civil"
              name="estadoCivil"
              value={form.estadoCivil || ""}
              onChange={updateField}
              options={[
                "Solteiro(a)",
                "Casado(a)",
                "Divorciado(a)",
                "Viúvo(a)",
                "União estável",
              ]}
            />
          </div>
          <div className="xl:col-span-2">
            <Field
              label="Escolaridade"
              name="escolaridade"
              value={form.escolaridade || ""}
              onChange={updateField}
              options={[
                "Fundamental",
                "Médio",
                "Superior",
                "Pós-graduação",
                "Não alfabetizado",
              ]}
            />
          </div>
          <div className="xl:col-span-3">
            <Field
              label="Nº de filhos"
              name="numeroFilhos"
              type="number"
              min={0}
              value={String(form.numeroFilhos ?? "")}
              onChange={updateField}
              placeholder="Quantidade"
              error={formErrors.numeroFilhos}
            />
          </div>
          <div className="xl:col-span-4">
            <Field
              label="Nome do responsável"
              name="nomeResponsavel"
              value={form.nomeResponsavel || ""}
              onChange={updateField}
              placeholder="Nome do responsável"
            />
          </div>
          <div className="xl:col-span-3">
            <Field
              label="Telefone do responsável"
              name="telefoneResponsavel"
              value={form.telefoneResponsavel || ""}
              onChange={updateField}
              placeholder="(00) 00000-0000"
              error={formErrors.telefoneResponsavel}
            />
          </div>
          <div className="xl:col-span-2">
            <Field
              label="Contato rede de apoio"
              name="contatoRedeApoio"
              value={form.contatoRedeApoio || ""}
              onChange={updateField}
              options={["Sim", "Não"]}
            />
          </div>
          <div className="xl:col-span-3">
            <Field
              label="Envio de documentos"
              name="envioDocumentos"
              value={form.envioDocumentos || ""}
              onChange={updateField}
              options={["Enviar", "Pendente", "Não necessário"]}
            />
          </div>
        </div>
      </Section>

      <Section title="2. Endereço" icon={<MapPin size={17} />}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-12">
          <div className="xl:col-span-2">
            <Field
              label="CEP"
              name="cep"
              value={form.cep || ""}
              onChange={updateField}
              placeholder="00000-000"
              error={formErrors.cep}
            />
            {cepLoading && (
              <p className="mt-1 text-[11px] text-sky-700">Consultando CEP...</p>
            )}
            {!cepLoading && cepMessage && (
              <p
                className={`mt-1 text-[11px] ${
                  cepMessage.startsWith("Endereço")
                    ? "text-emerald-700"
                    : "text-amber-700"
                }`}
              >
                {cepMessage}
              </p>
            )}
          </div>
          <div className="xl:col-span-4">
            <Field
              label="Logradouro (Rua/Avenida)"
              name="logradouro"
              value={form.logradouro || ""}
              onChange={updateField}
              placeholder="Rua, avenida, etc."
            />
          </div>
          <div className="xl:col-span-1">
            <Field
              label="Número"
              name="numero"
              value={form.numero || ""}
              onChange={updateField}
              placeholder="Nº"
            />
          </div>
          <div className="xl:col-span-5">
            <Field
              label="Complemento"
              name="complemento"
              value={form.complemento || ""}
              onChange={updateField}
              placeholder="Apartamento, bloco, referência..."
            />
          </div>
          <div className="xl:col-span-3">
            <Field
              label="Bairro"
              name="bairro"
              value={form.bairro || ""}
              onChange={updateField}
              placeholder="Bairro"
            />
          </div>
          <div className="xl:col-span-3">
            <Field
              label="Cidade"
              name="cidade"
              value={form.cidade || ""}
              onChange={updateField}
              placeholder="Cidade"
            />
          </div>
          <div className="xl:col-span-3">
            <Field
              label="Estado (UF)"
              name="estado"
              value={form.estado || ""}
              onChange={updateField}
              options={[
                "AC",
                "AL",
                "AP",
                "AM",
                "BA",
                "CE",
                "DF",
                "ES",
                "GO",
                "MA",
                "MT",
                "MS",
                "MG",
                "PA",
                "PB",
                "PR",
                "PE",
                "PI",
                "RJ",
                "RN",
                "RS",
                "RO",
                "RR",
                "SC",
                "SP",
                "SE",
                "TO",
              ]}
            />
          </div>
        </div>
      </Section>

      <Section title="3. Dados específicos" icon={<ClipboardList size={17} />}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-12">
          <div className="xl:col-span-3">
            <Field
              label="Demanda"
              name="demanda"
              value={form.demanda || ""}
              onChange={updateField}
              placeholder="Descreva a demanda"
            />
          </div>
          <div className="xl:col-span-4">
            <Field
              label="Descrição da queixa"
              name="descricaoQueixa"
              value={form.descricaoQueixa || ""}
              onChange={updateField}
              placeholder="Descreva a queixa"
            />
          </div>
          <div className="xl:col-span-3">
            <Field
              label="Tipo de atendimento"
              name="tipoAtendimento"
              value={form.tipoAtendimento || ""}
              onChange={updateField}
              options={["Consulta", "Acompanhamento", "Retorno", "Outro"]}
            />
          </div>
          <div className="xl:col-span-2">
            <Field
              label="Necessidades específicas"
              name="necessidadesEspecificas"
              value={form.necessidadesEspecificas || ""}
              onChange={updateField}
              placeholder="Descreva"
            />
          </div>
          <div className="xl:col-span-3">
            <Field
              label="Data de admissão"
              name="dataAdmissao"
              type="date"
              value={form.dataAdmissao || ""}
              onChange={updateField}
            />
          </div>
          <div className="xl:col-span-4">
            <Field
              label="Disponibilidade de horário"
              name="disponibilidadeHorario"
              value={form.disponibilidadeHorario || ""}
              onChange={updateField}
              options={["Calendário", "Manhã", "Tarde", "Noite", "Integral"]}
            />
          </div>
        </div>
      </Section>
    </>
  );

  return (
    <main className="min-h-full w-full min-w-0 flex-1 bg-slate-50 p-3 md:p-5">
      <div className="w-full min-w-0 space-y-5">
        <header className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#12466b]">
              Pacientes
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Gerencie os cadastros. A situação do paciente é atualizada pela fila de espera e pela gestão das triagens.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => { setShowArchived((current) => !current); setPage(1); setSearch(""); setError(""); setSuccess(""); }}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              {showArchived ? <Users size={17} /> : <Archive size={17} />}
              {showArchived ? "Ver pacientes ativos" : "Ver arquivados"}
            </button>
            {!showArchived && canCreate && (
              <button
                onClick={openCreate}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#075078] px-4 text-sm font-semibold text-white transition hover:bg-[#063d5d]"
              >
                <Plus size={17} /> Novo paciente
              </button>
            )}
          </div>
        </header>

        {showArchived ? (
          <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-amber-900">Cadastros arquivados</p>
                <p className="mt-1 text-sm text-amber-800">Retirados da operação, mas com dados e históricos preservados.</p>
              </div>
              <p className="text-2xl font-bold text-amber-900">{patients.length}</p>
            </div>
          </section>
        ) : (
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-sm text-slate-500">Total de pacientes <Users size={18} className="text-sky-700" /></div>
              <p className="mt-2 text-2xl font-bold text-slate-800">{patients.length}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-sm text-slate-500">Aguardando triagem</div>
              <p className="mt-2 text-2xl font-bold text-amber-600">{patients.filter((p) => p.status === "AGUARDANDO_TRIAGEM").length}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-sm text-slate-500">Em atendimento</div>
              <p className="mt-2 text-2xl font-bold text-emerald-700">{patients.filter((p) => p.status === "EM_ATENDIMENTO").length}</p>
            </div>
          </section>
        )}

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold text-slate-800">
                {showArchived ? "Pacientes arquivados" : "Lista de pacientes"}
              </h2>
              <p className="text-xs text-slate-500">
                {filtered.length} registro(s) {showArchived ? "arquivado(s)" : "encontrado(s)"}
              </p>
            </div>
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1 sm:w-72">
                <Search
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Buscar por nome, CPF, telefone..."
                  className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                />
              </div>
              <button
                onClick={() => void loadPatients()}
                title="Atualizar lista"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                <RefreshCw size={16} />
              </button>
            </div>
          </div>

          {error && (
            <div className="m-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}
          {success && (
            <div role="status" className="m-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              {success}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Paciente</th>
                  <th className="px-4 py-3 font-semibold">CPF</th>
                  <th className="px-4 py-3 font-semibold">Telefone</th>
                  <th className="px-4 py-3 font-semibold">
                    Data de nascimento
                  </th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-12 text-center text-slate-500"
                    >
                      Carregando pacientes...
                    </td>
                  </tr>
                ) : visiblePatients.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center">
                      <Users size={30} className="mx-auto mb-2 text-slate-300" />
                      <p className="font-medium text-slate-600">
                        Nenhum paciente encontrado
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        Cadastre um paciente ou altere sua pesquisa.
                      </p>
                    </td>
                  </tr>
                ) : (
                  visiblePatients.map((patient) => (
                    <tr
                      key={patient.id}
                      className="transition hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">
                          {patient.nomeCompleto || "Sem nome"}
                        </div>
                        {patient.arquivadoEm && (
                          <div className="mt-0.5 text-xs font-medium text-amber-700">
                            Arquivado em {formatDate(patient.arquivadoEm)}
                          </div>
                        )}
                        {showArchived && patient.motivoArquivamento && (
                          <div className="mt-0.5 text-xs text-slate-500">
                            Motivo: {patient.motivoArquivamento}
                          </div>
                        )}
                        {patient.email && (
                          <div className="mt-0.5 text-xs text-slate-400">
                            {patient.email}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {patient.cpf || "—"}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {patient.telefoneCelular || "—"}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {formatDate(patient.dataNascimento)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                          {STATUS_OPTIONS.find(
                            (option) => option.value === patient.status
                          )?.label ||
                            patient.status ||
                            "Não informado"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          {!showArchived && canQueueCreate && (!patient.status || !ACTIVE_FLOW_STATUSES.includes(patient.status as typeof ACTIVE_FLOW_STATUSES[number])) && (
                            <button
                              onClick={() => void handleSendToTriage(patient)}
                              title={patient.status === "CADASTRADO" ? "Enviar para a fila de triagem" : "Criar nova entrada na fila"}
                              aria-label={`Criar entrada na fila de triagem para ${patient.nomeCompleto || "paciente"}`}
                              className="rounded-md p-2 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700"
                            >
                              <ClipboardCheck size={16} />
                            </button>
                          )}
                          <button
                            onClick={() => setViewing(patient)}
                            title="Visualizar"
                            className="rounded-md p-2 text-slate-500 hover:bg-sky-50 hover:text-sky-700"
                          >
                            <Eye size={16} />
                          </button>
                          {!showArchived ? (
                            <>
                              {canEdit && (
                                <button
                                  onClick={() => openEdit(patient)}
                                  title="Editar"
                                  className="rounded-md p-2 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                                >
                                  <Pencil size={16} />
                                </button>
                              )}
                              {canArchive && (
                                <button
                                  onClick={() => void handleArchive(patient)}
                                  title="Arquivar cadastro"
                                  aria-label={`Arquivar ${patient.nomeCompleto || "paciente"}`}
                                  className="rounded-md p-2 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                                >
                                  <Archive size={16} />
                                </button>
                              )}
                            </>
                          ) : (
                            canEdit && (
                              <button
                                onClick={() => void handleRestore(patient)}
                                title="Restaurar cadastro"
                                aria-label={`Restaurar ${patient.nomeCompleto || "paciente"}`}
                                className="rounded-md p-2 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700"
                              >
                                <ArchiveRestore size={16} />
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              Página {page} de {totalPages}
            </p>
            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 px-3 text-xs text-slate-600 disabled:opacity-40"
              >
                <ChevronLeft size={14} /> Anterior
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() =>
                  setPage((current) => Math.min(totalPages, current + 1))
                }
                className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 px-3 text-xs text-slate-600 disabled:opacity-40"
              >
                Próxima <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </section>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 md:p-6">
          <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 md:px-7">
              <div>
                <h2 className="text-lg font-bold text-[#12466b]">
                  {editing ? "Editar paciente" : "Cadastrar paciente"}
                </h2>
                <p className="text-xs text-slate-500">
                  Preencha os dados para salvar o cadastro.
                </p>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                aria-label="Fechar"
              >
                <X size={20} />
              </button>
            </div>

            <form
              onSubmit={handleSave}
              className="min-h-0 flex-1 overflow-y-auto p-5 md:p-7"
            >
              <div className="space-y-6">{inputRows}</div>
              <div className="mt-6 flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-10 rounded-lg border border-slate-200 px-5 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#075078] px-6 text-sm font-semibold text-white hover:bg-[#063d5d] disabled:opacity-60"
                >
                  <Save size={16} />
                  {saving
                    ? "Salvando..."
                    : editing
                      ? "Salvar alterações"
                      : "Cadastrar paciente"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 md:p-6">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-lg font-bold text-[#12466b]">
                  Dados do paciente
                </h2>
                <p className="text-sm text-slate-500">{viewing.nomeCompleto}</p>
              </div>
              <button
                onClick={() => setViewing(null)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                aria-label="Fechar"
              >
                <X size={20} />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
              {[
                ["Nome completo", viewing.nomeCompleto],
                ["Nome social", viewing.nomeSocial],
                ["CPF", viewing.cpf],
                ["RG", viewing.rg],
                ["Data de nascimento", formatDate(viewing.dataNascimento)],
                ["Gênero", viewing.genero],
                ["Telefone celular", viewing.telefoneCelular],
                ["E-mail", viewing.email],
                ["CEP", viewing.cep],
                ["Logradouro", viewing.logradouro],
                ["Número", viewing.numero],
                ["Complemento", viewing.complemento],
                ["Bairro", viewing.bairro],
                ["Cidade", viewing.cidade],
                ["Estado", viewing.estado],
                ["Demanda", viewing.demanda],
                ["Descrição da queixa", viewing.descricaoQueixa],
                ["Tipo de atendimento", viewing.tipoAtendimento],
                ["Status", viewing.status],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="min-w-0 border-b border-slate-100 pb-2"
                >
                  <p className="text-xs font-semibold text-slate-500">
                    {label}
                  </p>
                  <p className="mt-1 break-words text-sm text-slate-800">
                    {value || "—"}
                  </p>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 p-5">
              {canEdit && (
                <button
                  onClick={() => {
                    const patient = viewing;
                    setViewing(null);
                    openEdit(patient);
                  }}
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#075078] px-4 text-sm font-semibold text-white hover:bg-[#063d5d]"
                >
                  <Pencil size={15} /> Editar
                </button>
              )}
              <button
                onClick={() => setViewing(null)}
                className="h-9 rounded-lg border border-slate-200 px-4 text-sm text-slate-600 hover:bg-slate-50"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default function PacientesPage() {
  return (
    <PermissionGuard modulo="PACIENTES" acao="VISUALIZAR">
      <PacientesContent />
    </PermissionGuard>
  );
}