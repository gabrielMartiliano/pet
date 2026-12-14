'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/components/auth/auth-provider';
import { PermissionGuard } from '@/components/auth/permission-guard';
import {
  Search,
  Plus,
  RefreshCw,
  Phone,
  Clock3,
  Users,
  X,
  AlertCircle,
  History,
  ArrowRightLeft,
  ClipboardCheck,
  CalendarClock,
  UserRound,
  Filter,
  Check,
} from 'lucide-react';

type StaffOption = {
  id: number;
  nome: string;
  funcoes?: string[];
};

type Patient = {
  id: string;
  nomeCompleto: string;
  nomeSocial?: string | null;
  cpf?: string | null;
  telefoneCelular?: string | null;
  telefone?: string | null;
};

type Attempt = {
  id: string;
  dataContato: string;
  createdAt?: string | null;
  resultado: string;
  observacao?: string | null;
  proximoContatoEm?: string | null;
  autorNome?: string | null;
};

type HistoryItem = {
  id: string;
  situacao: string;
  motivo?: string | null;
  createdAt: string;
  autorNome?: string | null;
  campo?: string | null;
  valorAnterior?: string | null;
  valorNovo?: string | null;
};

type TimelineEvent = {
  id: string;
  tipo: string;
  titulo: string;
  descricao?: string | null;
  createdAt: string;
  autorId?: number | null;
  autorNome?: string | null;
  anterior?: string | null;
  novo?: string | null;
  justificativa?: string | null;
  legado?: boolean;
};

type Entry = {
  id: string;
  pacienteId: string;
  dataEntrada: string;
  situacao: string;
  passouTriagem: boolean;
  observacao?: string | null;
  paciente: Patient;
  tentativas?: Attempt[];
  historico?: HistoryItem[];
  dataSaida?: string | null;
  motivoSaida?: string | null;
  proximoContatoEm?: string | null;
  responsavelNome?: string | null;
  triagemEm?: string | null;
  triagemObservacao?: string | null;
  triagemResponsavel?: string | null;
};

type QueueStats = {
  total?: number;
  waitingTriage?: number;
  waitingSlot?: number;
  overdueContact?: number;
  longWait?: number;
};

type ModalKind = 'details' | 'contact' | 'status' | 'followup' | null;

const API_URL = process.env.NEXT_PUBLIC_BACKEND_URL;
const SITUACOES = [
  ['AGUARDANDO_TRIAGEM', 'Aguardando triagem'],
  ['TRIAGEM_REALIZADA', 'Triagem realizada'],
  ['AGUARDANDO_VAGA', 'Aguardando vaga'],
  ['EM_ATENDIMENTO', 'Em atendimento'],
  ['ENCAMINHADO_OUTRO_SERVICO', 'Encaminhado a outro serviço'],
  ['DESISTIU', 'Desistiu'],
  ['FINALIZADO', 'Finalizado'],
  ['CANCELADO', 'Cancelado'],
] as const;

// A triagem é registrada no formulário próprio. Por isso, ela não aparece
// como uma opção de alteração da situação da fila.
// A fila só permite encerramentos administrativos. Triagem e início do atendimento
// são registrados nos respectivos módulos, para não haver mudança manual de etapa.
const SITUACOES_EDITAVEIS = SITUACOES.filter(([value]) => ['DESISTIU', 'CANCELADO'].includes(value));

const RESULTADOS = [
  ['ATENDEU', 'Atendeu'],
  ['NAO_ATENDEU', 'Não atendeu'],
  ['RETORNAR_DEPOIS', 'Retornar depois'],
  ['DESISTIU', 'Desistiu'],
  ['NUMERO_INVALIDO', 'Número inválido'],
  ['OUTRO', 'Outro'],
] as const;

const TERMINAIS = ['DESISTIU', 'FINALIZADO', 'CANCELADO', 'ENCAMINHADO_OUTRO_SERVICO'];
const label = (value: string) => SITUACOES.find(([key]) => key === value)?.[1] ?? value;
const resultLabel = (value: string) => RESULTADOS.find(([key]) => key === value)?.[1] ?? value;

function today(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseLocalDate(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day);
  }
  return new Date(value);
}

function dateInputValue(value?: string | null): string {
  if (!value) return today();
  // Datas sem horário são tratadas como datas locais para não retroceder um dia.
  const date = parseLocalDate(value);
  if (Number.isNaN(date.getTime())) return today();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toApiDate(value: string): string | undefined {
  if (!value) return undefined;
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return undefined;
  // Meio-dia local evita que a data mude ao serializar para UTC.
  return new Date(year, month - 1, day, 12, 0, 0).toISOString();
}

function dateBR(value?: string | null): string {
  if (!value) return '—';
  const date = parseLocalDate(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('pt-BR');
}

// Exibe o instante real do evento no fuso de Palmas/Tocantins.
function dateTimeBR(value?: string | null): string {
  if (!value) return '—';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  const formatted = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Araguaina',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);

  return formatted.replace(',', ' às');
}

function dateKey(value?: string | null): string {
  return value ? dateInputValue(value) : '';
}

function isDue(value?: string | null): boolean {
  return Boolean(value && dateKey(value) <= today());
}

function daysInQueue(start: string, closed?: string | null): number {
  const startDate = parseLocalDate(start);
  const endDate = closed ? parseLocalDate(closed) : new Date();
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return 0;
  const startDay = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate()).getTime();
  const endDay = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate()).getTime();
  return Math.max(0, Math.floor((endDay - startDay) / 86400000));
}

function extractQueueEntries(response: unknown): Entry[] {
  if (Array.isArray(response)) return response as Entry[];
  if (
    typeof response === 'object' &&
    response !== null &&
    'data' in response &&
    Array.isArray((response as { data?: unknown }).data)
  ) {
    return (response as { data: Entry[] }).data;
  }
  return [];
}

function getLatestAttempt(attempts?: Attempt[]): Attempt | undefined {
  return [...(attempts ?? [])].sort(
    (a, b) => new Date(b.dataContato).getTime() - new Date(a.dataContato).getTime(),
  )[0];
}

function FilaEsperaContent() {
  const { hasPermission } = useAuth();
  const canCreateQueue = hasPermission('FILA_ESPERA', 'CRIAR');
  const canEditQueue = hasPermission('FILA_ESPERA', 'EDITAR');
  const canViewTriagens = hasPermission('TRIAGENS', 'VISUALIZAR');

  const [entries, setEntries] = useState<Entry[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [stats, setStats] = useState<QueueStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [timelinePage, setTimelinePage] = useState(1);
  const [timelinePages, setTimelinePages] = useState(1);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineType, setTimelineType] = useState('');
  const [timelineFrom, setTimelineFrom] = useState('');
  const [timelineTo, setTimelineTo] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [triageFilter, setTriageFilter] = useState('');
  const [contactFilter, setContactFilter] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [patientSearch, setPatientSearch] = useState('');
  const [selected, setSelected] = useState<Entry | null>(null);
  const [modal, setModal] = useState<ModalKind>(null);
  const [modalError, setModalError] = useState('');
  const detailRequestId = useRef(0);

  const [form, setForm] = useState({ pacienteId: '', dataEntrada: today(), observacao: '' });
  const [contact, setContact] = useState({
    resultado: 'NAO_ATENDEU',
    dataContato: today(),
    observacao: '',
    proximoContatoEm: '',
  });
  const [nextStatus, setNextStatus] = useState('AGUARDANDO_TRIAGEM');
  const [reason, setReason] = useState('');
  const [followup, setFollowup] = useState({ responsavelNome: '', proximoContatoEm: '' });
  const [followupStaff, setFollowupStaff] = useState<StaffOption[]>([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffDropdownOpen, setStaffDropdownOpen] = useState(false);

  const request = useCallback(async <T = unknown>(path: string, init?: RequestInit): Promise<T> => {
    if (!API_URL) throw new Error('NEXT_PUBLIC_BACKEND_URL não foi configurada.');

    const response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
      credentials: 'include',
    });

    const raw = await response.text();
    let body: unknown = null;
    if (raw) {
      try {
        body = JSON.parse(raw);
      } catch {
        body = raw;
      }
    }

    if (!response.ok) {
      const apiMessage = typeof body === 'object' && body !== null && 'message' in body
        ? (body as { message?: string | string[] }).message
        : undefined;
      const message = Array.isArray(apiMessage)
        ? apiMessage.join(', ')
        : apiMessage || (typeof body === 'string' ? body : `Erro ${response.status}`);
      throw new Error(message);
    }

    return body as T;
  }, []);


  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [queueResponse, peopleResponse, statsResponse] = await Promise.all([
        request('/fila-espera?limit=100'),
        request<Patient[] | { data?: Patient[] }>('/pacientes?limit=100').catch(() => [] as Patient[]),
        request<QueueStats | null>('/fila-espera/estatisticas').catch(() => null),
      ]);
      setEntries(extractQueueEntries(queueResponse));
      setPatients(Array.isArray(peopleResponse) ? peopleResponse : peopleResponse?.data ?? []);
      setStats(statsResponse && typeof statsResponse === 'object' && !Array.isArray(statsResponse) ? statsResponse : null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível carregar a fila.');
    } finally {
      setLoading(false);
    }
  }, [request]);

  const refreshEntries = useCallback(async () => {
    const [queueResponse, statsResponse] = await Promise.all([
      request('/fila-espera?limit=100'),
      request<QueueStats | null>('/fila-espera/estatisticas').catch(() => null),
    ]);
    setEntries(extractQueueEntries(queueResponse));
    if (statsResponse && typeof statsResponse === 'object' && !Array.isArray(statsResponse)) setStats(statsResponse);
  }, [request]);

  const closeModal = useCallback(() => {
    if (saving) return;
    detailRequestId.current += 1;
    setModal(null);
    setSelected(null);
    setModalError('');
    setDetailsLoading(false);
  }, [saving]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void load();
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  useEffect(() => {
    if (modal !== 'followup') return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      setStaffLoading(true);
      return Promise.all(['COORDENADOR', 'SUPERVISOR', 'ESTAGIARIO'].map((funcao) =>
        request(`/fila-espera/equipe?funcao=${funcao}`),
      ))
        .then((groups) => {
          if (cancelled) return;
          const unique = new Map<number, StaffOption>();
          for (const person of groups.flat() as StaffOption[]) {
            if (person && Number.isFinite(Number(person.id)) && person.nome) {
              const id = Number(person.id);
              const previous = unique.get(id);
              unique.set(id, {
                id,
                nome: person.nome,
                funcoes: [...new Set([...(previous?.funcoes ?? []), ...(person.funcoes ?? [])])],
              });
            }
          }
          setFollowupStaff([...unique.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
        })
        .catch((e) => {
          if (!cancelled) setModalError(e instanceof Error ? e.message : 'Não foi possível carregar os responsáveis.');
        })
        .finally(() => { if (!cancelled) setStaffLoading(false); });
    });
    return () => { cancelled = true; };
  }, [modal, request]);

  // Fecha a janela com Esc, sem interromper uma gravação em andamento.
  useEffect(() => {
    if (!modal && !createOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || saving) return;
      if (createOpen) {
        setCreateOpen(false);
        setModalError('');
      } else {
        closeModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modal, createOpen, saving, closeModal]);

  useEffect(() => {
    if (!success) return;
    const timer = window.setTimeout(() => setSuccess(''), 4500);
    return () => window.clearTimeout(timer);
  }, [success]);

  const filtered = useMemo(() => entries.filter((entry) => {
    const query = search.toLowerCase().trim();
    const patientText = [
      entry.paciente?.nomeCompleto,
      entry.paciente?.nomeSocial,
      entry.paciente?.cpf,
      entry.paciente?.telefone,
      entry.paciente?.telefoneCelular,
    ].filter(Boolean).join(' ').toLowerCase();

    return (!filter || entry.situacao === filter)
      && (!triageFilter || (triageFilter === 'REALIZADA' ? entry.passouTriagem : !entry.passouTriagem))
      && (!contactFilter || (!TERMINAIS.includes(entry.situacao) && isDue(entry.proximoContatoEm)))
      && patientText.includes(query);
  }), [entries, filter, triageFilter, contactFilter, search]);

  const matchingPatients = useMemo(() => {
    const term = patientSearch.trim().toLowerCase();
    if (!term) return patients.slice(0, 10);
    return patients.filter((patient) => [
      patient.nomeCompleto,
      patient.nomeSocial,
      patient.cpf,
      patient.telefone,
      patient.telefoneCelular,
    ].filter(Boolean).join(' ').toLowerCase().includes(term)).slice(0, 10);
  }, [patients, patientSearch]);

  const matchingFollowupStaff = useMemo(() => {
    const term = followup.responsavelNome.trim().toLocaleLowerCase('pt-BR');
    return followupStaff.filter((person) => !term || person.nome.toLocaleLowerCase('pt-BR').includes(term)).slice(0, 8);
  }, [followupStaff, followup.responsavelNome]);

  const chosenPatient = patients.find((patient) => patient.id === form.pacienteId);
  const activeEntries = entries.filter((entry) => !TERMINAIS.includes(entry.situacao));
  // APIs antigas retornavam total de todos os registros; só usamos total quando
  // a resposta também contém o contrato novo de estatísticas da fila ativa.
  const hasEnhancedStats = typeof stats?.waitingTriage === 'number';
  const activeCount = hasEnhancedStats ? (stats?.total ?? activeEntries.length) : activeEntries.length;
  const waitingTriage = stats?.waitingTriage ?? activeEntries.filter((entry) => !entry.passouTriagem).length;
  const waitingSlot = stats?.waitingSlot ?? activeEntries.filter((entry) => entry.situacao === 'AGUARDANDO_VAGA').length;
  const overdueContact = stats?.overdueContact ?? activeEntries.filter((entry) => isDue(entry.proximoContatoEm)).length;
  const longWait = stats?.longWait ?? activeEntries.filter((entry) => daysInQueue(entry.dataEntrada) >= 30).length;

  function showAction(which: Exclude<ModalKind, 'details' | null>, entry: Entry) {
    detailRequestId.current += 1;
    setSelected(entry);
    setModalError('');
    setSuccess('');
    setModal(which);

    setContact({
      resultado: 'NAO_ATENDEU',
      dataContato: today(),
      observacao: '',
      proximoContatoEm: '',
    });
    setNextStatus(SITUACOES_EDITAVEIS.some(([value]) => value === entry.situacao) ? entry.situacao : '');
    setReason('');
    setFollowup({
      responsavelNome: entry.responsavelNome ?? '',
      proximoContatoEm: entry.proximoContatoEm ? dateInputValue(entry.proximoContatoEm) : '',
    });
  }

  async function loadTimeline(entryId: string, page = 1, append = false) {
    setTimelineLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (timelineType) params.set('tipo', timelineType);
      if (timelineFrom) params.set('de', timelineFrom);
      if (timelineTo) params.set('ate', timelineTo);
      const response = await request<{
        data?: TimelineEvent[];
        pagination?: { page?: number; totalPages?: number };
      }>(`/fila-espera/${encodeURIComponent(entryId)}/historico-completo?${params.toString()}`);
      setTimeline((current) => append ? [...current, ...(response.data ?? [])] : (response.data ?? []));
      setTimelinePage(response.pagination?.page ?? page);
      setTimelinePages(response.pagination?.totalPages ?? 1);
    } finally {
      setTimelineLoading(false);
    }
  }

  async function openDetails(entry: Entry) {
    const requestId = ++detailRequestId.current;
    setSelected(entry);
    setModal('details');
    setModalError('');
    setSuccess('');
    setDetailsLoading(true);
    setTimeline([]);
    setTimelinePage(1);
    setTimelineType('');
    setTimelineFrom('');
    setTimelineTo('');

    try {
      const fullEntry = await request(`/fila-espera/${encodeURIComponent(entry.id)}`);
      if (detailRequestId.current === requestId) {
        setSelected(fullEntry as Entry);
        const initialTimeline = await request<{
          data?: TimelineEvent[];
          pagination?: { page?: number; totalPages?: number };
        }>(`/fila-espera/${encodeURIComponent(entry.id)}/historico-completo?page=1&limit=20`);
        if (detailRequestId.current === requestId) {
          setTimeline(initialTimeline.data ?? []);
          setTimelinePage(initialTimeline.pagination?.page ?? 1);
          setTimelinePages(initialTimeline.pagination?.totalPages ?? 1);
        }
      }
    } catch (e) {
      if (detailRequestId.current === requestId) {
        setModal(null);
        setSelected(null);
        setError(e instanceof Error ? e.message : 'Não foi possível carregar o histórico completo.');
      }
    } finally {
      if (detailRequestId.current === requestId) setDetailsLoading(false);
    }
  }

  async function finishAction(message: string) {
    // A gravação já foi aceita pela API: fecha o formulário e retorna à tabela.
    setModal(null);
    setSelected(null);
    setModalError('');
    setSuccess(message);

    try {
      await refreshEntries();
    } catch (e) {
      setError(e instanceof Error
        ? `A alteração foi salva, mas a lista não pôde ser atualizada: ${e.message}`
        : 'A alteração foi salva, mas a lista não pôde ser atualizada.');
    }
  }

  function closeCreate() {
    if (saving) return;
    setCreateOpen(false);
    setModalError('');
    setPatientSearch('');
  }

  async function createEntry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setModalError('');
    if (!form.pacienteId) {
      setModalError('Selecione um paciente cadastrado.');
      return;
    }
    const dataEntrada = toApiDate(form.dataEntrada);
    if (!dataEntrada) {
      setModalError('Informe uma data de entrada válida.');
      return;
    }

    try {
      setSaving(true);
      await request('/fila-espera', {
        method: 'POST',
        body: JSON.stringify({
          pacienteId: form.pacienteId,
          dataEntrada,
          observacao: form.observacao.trim() || undefined,
        }),
      });
      setCreateOpen(false);
      setForm({ pacienteId: '', dataEntrada: today(), observacao: '' });
      setPatientSearch('');
      setSuccess('Paciente adicionado à fila com sucesso.');
      try {
        await refreshEntries();
      } catch (refreshError) {
        setError(refreshError instanceof Error
          ? `Paciente adicionado, mas a lista não pôde ser atualizada: ${refreshError.message}`
          : 'Paciente adicionado, mas a lista não pôde ser atualizada.');
      }
    } catch (e) {
      setModalError(e instanceof Error ? e.message : 'Falha ao adicionar à fila.');
    } finally {
      setSaving(false);
    }
  }

  async function saveContact(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setModalError('');
    const dataContato = toApiDate(contact.dataContato);
    if (!dataContato) {
      setModalError('Informe uma data de contato válida.');
      return;
    }
    if (contact.dataContato > today()) {
      setModalError('A data do contato não pode estar no futuro.');
      return;
    }
    if (contact.proximoContatoEm && contact.proximoContatoEm < contact.dataContato) {
      setModalError('O próximo contato não pode ser anterior à data do contato registrado.');
      return;
    }

    try {
      setSaving(true);
      await request(`/fila-espera/${encodeURIComponent(selected.id)}/tentativas-contato`, {
        method: 'POST',
        body: JSON.stringify({
          resultado: contact.resultado,
          dataContato,
          proximoContatoEm: contact.proximoContatoEm ? toApiDate(contact.proximoContatoEm) : undefined,
          observacao: contact.observacao.trim() || undefined,
        }),
      });

      await finishAction(contact.resultado === 'DESISTIU'
        ? 'Contato registrado. A entrada foi encerrada por desistência.'
        : 'Contato registrado com sucesso.');
    } catch (e) {
      setModalError(e instanceof Error ? e.message : 'Falha ao registrar contato.');
    } finally {
      setSaving(false);
    }
  }

  async function saveStatus(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setModalError('');

    if (nextStatus === selected.situacao) {
      setModalError('Selecione uma situação diferente da atual.');
      return;
    }
    if (TERMINAIS.includes(nextStatus) && !reason.trim()) {
      setModalError('Informe o motivo para encerrar ou encaminhar este registro.');
      return;
    }

    try {
      setSaving(true);
      await request(`/fila-espera/${encodeURIComponent(selected.id)}/situacao`, {
        method: 'PATCH',
        body: JSON.stringify({
          situacao: nextStatus,
          motivoSaida: reason.trim() || undefined,
        }),
      });
      await finishAction('Situação atualizada com sucesso.');
    } catch (e) {
      setModalError(e instanceof Error ? e.message : 'Falha ao atualizar situação.');
    } finally {
      setSaving(false);
    }
  }

  async function saveFollowup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setModalError('');

    try {
      setSaving(true);
      await request(`/fila-espera/${encodeURIComponent(selected.id)}/acompanhamento`, {
        method: 'PATCH',
        body: JSON.stringify({
          responsavelNome: followup.responsavelNome.trim() || null,
          proximoContatoEm: followup.proximoContatoEm ? toApiDate(followup.proximoContatoEm) : null,
        }),
      });
      await finishAction('Acompanhamento salvo com sucesso.');
    } catch (e) {
      setModalError(e instanceof Error ? e.message : 'Falha ao salvar acompanhamento.');
    } finally {
      setSaving(false);
    }
  }

  const input = 'mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-sky-600 focus:ring-2 focus:ring-sky-100';
  const button = 'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50';
  const modalErrorBox = modalError ? (
    <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
      <AlertCircle size={17} className="mt-0.5 shrink-0" />
      <span>{modalError}</span>
    </div>
  ) : null;

  const modalTitle = modal === 'details' ? 'Histórico do registro'
    : modal === 'contact' ? 'Registrar contato'
      : modal === 'status' ? 'Alterar situação'
        : modal === 'followup' ? 'Acompanhamento' : '';

  return (
    <main className="min-h-full w-full bg-slate-50 p-3 md:p-6">
      <div className="mx-auto w-full max-w-[1600px] space-y-5">
        <header className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-sky-700">Gestão de atendimento</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Fila de espera</h1>
            <p className="mt-1 text-sm text-slate-500">Acompanhe contatos, prazos e permanência na fila. Registre desistências/cancelamentos aqui; decisões de triagem são feitas no módulo próprio.</p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => void load()} disabled={loading} className={`${button} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}>
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Atualizar
            </button>
            {canViewTriagens && (
              <Link href="/gestaoTriagens" className={`${button} border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100`}>
                <ClipboardCheck size={16} /> Gestão de triagens
              </Link>
            )}
            {canCreateQueue && (
              <button type="button" onClick={() => {
                setModalError('');
                setSuccess('');
                setForm({ pacienteId: '', dataEntrada: today(), observacao: '' });
                setPatientSearch('');
                setCreateOpen(true);
              }} className={`${button} bg-[#075078] text-white hover:bg-[#063d5d]`}>
                <Plus size={16} /> Adicionar à fila
              </button>
            )}
          </div>
        </header>

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertCircle size={17} className="mt-0.5 shrink-0" />
            <span>{error}</span>
            <button type="button" onClick={() => setError('')} className="ml-auto" aria-label="Fechar mensagem"><X size={16} /></button>
          </div>
        )}

        {success && (
          <div role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            <Check size={17} className="shrink-0" />
            <span>{success}</span>
            <button type="button" onClick={() => setSuccess('')} className="ml-auto" aria-label="Fechar confirmação"><X size={16} /></button>
          </div>
        )}

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {[
            { title: 'Fila ativa', value: activeCount, icon: Users, tone: 'text-sky-700' },
            { title: 'Aguardando triagem', value: waitingTriage, icon: ClipboardCheck, tone: 'text-amber-700' },
            { title: 'Aguardando vaga', value: waitingSlot, icon: Clock3, tone: 'text-indigo-700' },
            { title: 'Contatos pendentes', value: overdueContact, icon: Phone, tone: 'text-rose-700' },
            { title: 'Espera acima de 30 dias', value: longWait, icon: CalendarClock, tone: 'text-orange-700' },
          ].map((card) => (
            <div key={card.title} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-sm text-slate-500">{card.title}<card.icon size={18} className={card.tone} /></div>
              <p className="mt-2 text-2xl font-bold text-slate-900">{card.value}</p>
            </div>
          ))}
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h2 className="font-semibold text-slate-900">Registros da fila</h2>
              <p className="text-xs text-slate-500">{filtered.length} registro(s) exibido(s) nesta página</p>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
              <div className="relative">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input className={`${input} mt-0 min-w-[220px] pl-9`} placeholder="Buscar nome, CPF ou telefone" value={search} onChange={(event) => setSearch(event.target.value)} />
              </div>
              <select className={`${input} mt-0`} value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filtrar por situação">
                <option value="">Todas as situações</option>
                {SITUACOES.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </select>
              <select className={`${input} mt-0`} value={triageFilter} onChange={(event) => setTriageFilter(event.target.value)} aria-label="Filtrar por triagem">
                <option value="">Todas as triagens</option>
                <option value="PENDENTE">Triagem pendente</option>
                <option value="REALIZADA">Triagem realizada</option>
              </select>
              <button type="button" onClick={() => setContactFilter((current) => !current)} className={`${button} ${contactFilter ? 'border border-rose-200 bg-rose-50 text-rose-700' : 'border border-slate-200 text-slate-700 hover:bg-slate-50'}`}>
                <Filter size={16} /> {contactFilter ? 'Exibindo contatos vencidos' : 'Contatos vencidos'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1250px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Paciente</th>
                  <th className="px-4 py-3">Entrada</th>
                  <th className="px-4 py-3">Espera</th>
                  <th className="px-4 py-3">Triagem</th>
                  <th className="px-4 py-3">Situação</th>
                  <th className="px-4 py-3">Responsável</th>
                  <th className="px-4 py-3">Próximo contato</th>
                  <th className="px-4 py-3">Último contato</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={9} className="px-4 py-12 text-center text-slate-500">Carregando fila...</td></tr>
                ) : !filtered.length ? (
                  <tr><td colSpan={9} className="px-4 py-12 text-center text-slate-500">Nenhum registro encontrado.</td></tr>
                ) : filtered.map((entry) => {
                  const latest = getLatestAttempt(entry.tentativas);
                  const isClosed = TERMINAIS.includes(entry.situacao);
                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-800">{entry.paciente?.nomeSocial || entry.paciente?.nomeCompleto || 'Paciente'}</p>
                        <p className="text-xs text-slate-400">{entry.paciente?.cpf || 'CPF não informado'} · {entry.paciente?.telefoneCelular || entry.paciente?.telefone || 'Sem telefone'}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{dateBR(entry.dataEntrada)}</td>
                      <td className="px-4 py-3"><span className={`font-semibold ${daysInQueue(entry.dataEntrada, entry.dataSaida) >= 30 ? 'text-orange-700' : 'text-slate-800'}`}>{daysInQueue(entry.dataEntrada, entry.dataSaida)} dia(s)</span></td>
                      <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${entry.passouTriagem ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{entry.passouTriagem ? 'Realizada' : 'Pendente'}</span></td>
                      <td className="px-4 py-3"><span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800">{label(entry.situacao)}</span></td>
                      <td className="px-4 py-3 text-slate-600">{entry.responsavelNome || 'Não atribuído'}</td>
                      <td className="px-4 py-3 text-slate-600">{dateBR(entry.proximoContatoEm)}</td>
                      <td className="px-4 py-3 text-slate-600">{latest ? `${dateBR(latest.dataContato)} · ${resultLabel(latest.resultado)}` : 'Sem contato'}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <button type="button" title="Visualizar histórico" aria-label={`Visualizar histórico de ${entry.paciente?.nomeCompleto ?? 'paciente'}`} onClick={() => void openDetails(entry)} className="rounded-md p-2 text-slate-500 hover:bg-sky-50 hover:text-sky-700"><History size={17} /></button>
                          {canEditQueue && (
                            <>
                              <button type="button" disabled={isClosed} title={isClosed ? 'Registro encerrado' : 'Registrar contato'} aria-label={`Registrar contato de ${entry.paciente?.nomeCompleto ?? 'paciente'}`} onClick={() => showAction('contact', entry)} className="rounded-md p-2 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700"><Phone size={17} /></button>
                              <button type="button" disabled={isClosed} title={isClosed ? 'Registro encerrado' : 'Acompanhamento'} aria-label={`Acompanhamento de ${entry.paciente?.nomeCompleto ?? 'paciente'}`} onClick={() => showAction('followup', entry)} className="rounded-md p-2 text-slate-500 hover:bg-amber-50 hover:text-amber-700"><UserRound size={17} /></button>
                              <button type="button" disabled={isClosed} title={isClosed ? 'Registro encerrado' : 'Registrar desistência ou cancelamento'} aria-label={`Alterar situação de ${entry.paciente?.nomeCompleto ?? 'paciente'}`} onClick={() => showAction('status', entry)} className="rounded-md p-2 text-slate-500 hover:bg-orange-50 hover:text-orange-700 disabled:cursor-not-allowed disabled:opacity-40"><ArrowRightLeft size={17} /></button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
        <p className="text-xs text-slate-500">O histórico é somente para consulta. Para registrar alterações, use as ações da linha do paciente. Os eventos exibem data e horário de registro no fuso de Palmas (TO); datas previstas continuam exibidas somente como data.</p>
      </div>

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3">
          <form onSubmit={createEntry} className="max-h-[92vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <div><h2 className="text-lg font-bold text-slate-900">Adicionar à fila</h2><p className="text-xs text-slate-500">Selecione um paciente já cadastrado. A triagem será registrada separadamente.</p></div>
              <button type="button" onClick={closeCreate} disabled={saving} aria-label="Fechar" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X /></button>
            </div>
            {modalErrorBox}
            <div className="relative">
              <label className="block text-sm font-semibold text-slate-700">Buscar paciente *</label>
              {chosenPatient ? (
                <div className="mt-1 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                  <div><p className="font-semibold text-emerald-800">{chosenPatient.nomeSocial || chosenPatient.nomeCompleto}</p><p className="text-xs text-emerald-700">{chosenPatient.cpf || 'CPF não informado'}</p></div>
                  <button type="button" onClick={() => setForm((current) => ({ ...current, pacienteId: '' }))} aria-label="Trocar paciente"><X size={17} /></button>
                </div>
              ) : (
                <>
                  <input autoComplete="off" className={input} value={patientSearch} onChange={(event) => setPatientSearch(event.target.value)} placeholder="Nome, CPF ou telefone" />
                  {patientSearch && (
                    <div className="absolute z-10 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                      {matchingPatients.length ? matchingPatients.map((patient) => (
                        <button type="button" key={patient.id} onClick={() => { setForm((current) => ({ ...current, pacienteId: patient.id })); setPatientSearch(''); }} className="block w-full border-b border-slate-100 px-3 py-2 text-left last:border-0 hover:bg-slate-50">
                          <span className="block font-medium">{patient.nomeSocial || patient.nomeCompleto}</span>
                          <span className="text-xs text-slate-500">{patient.cpf || 'CPF não informado'} · {patient.telefoneCelular || patient.telefone || 'Sem telefone'}</span>
                        </button>
                      )) : <p className="px-3 py-3 text-sm text-slate-500">Nenhum paciente encontrado entre os registros carregados.</p>}
                    </div>
                  )}
                </>
              )}
            </div>
            <label className="block text-sm font-semibold">Data de entrada<input required type="date" max={today()} className={input} value={form.dataEntrada} onChange={(event) => setForm((current) => ({ ...current, dataEntrada: event.target.value }))} /></label>
            <label className="block text-sm font-semibold">Observações iniciais<textarea rows={3} className={input} value={form.observacao} onChange={(event) => setForm((current) => ({ ...current, observacao: event.target.value }))} /></label>
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button type="button" onClick={closeCreate} disabled={saving} className={`${button} border border-slate-200 text-slate-600 hover:bg-slate-50`}>Cancelar</button>
              <button disabled={saving || !form.pacienteId || !form.dataEntrada} className={`${button} bg-[#075078] text-white hover:bg-[#063d5d]`}>{saving ? 'Salvando...' : 'Adicionar à fila'}</button>
            </div>
          </form>
        </div>
      )}

      {selected && modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3">
          <section role="dialog" aria-modal="true" aria-labelledby="queue-modal-title" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="queue-modal-title" className="text-lg font-bold text-slate-900">{modalTitle}</h2>
                <p className="text-sm text-slate-500">{selected.paciente?.nomeSocial || selected.paciente?.nomeCompleto} · Entrada em {dateBR(selected.dataEntrada)}</p>
              </div>
              <button type="button" onClick={closeModal} disabled={saving} aria-label="Fechar janela" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X /></button>
            </div>

            {modalErrorBox}

            {modal !== 'details' && (
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-800">{label(selected.situacao)}</span>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${selected.passouTriagem ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>Triagem {selected.passouTriagem ? 'realizada' : 'pendente'}</span>
              </div>
            )}

            {modal === 'details' && (
              detailsLoading ? (
                <div className="flex items-center justify-center gap-2 py-14 text-sm text-slate-500"><RefreshCw size={17} className="animate-spin" /> Carregando histórico completo...</div>
              ) : (
                <>
                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-4">
                    <div><p className="text-xs text-slate-500">Tempo na fila</p><p className="font-semibold">{daysInQueue(selected.dataEntrada, selected.dataSaida)} dias</p></div>
                    <div><p className="text-xs text-slate-500">Responsável</p><p className="font-semibold">{selected.responsavelNome || 'Não atribuído'}</p></div>
                    <div><p className="text-xs text-slate-500">Próximo contato</p><p className="font-semibold">{dateBR(selected.proximoContatoEm)}</p></div>
                    <div><p className="text-xs text-slate-500">Último contato</p><p className="font-semibold">{dateBR(getLatestAttempt(selected.tentativas)?.dataContato)}</p></div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-800">{label(selected.situacao)}</span>
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${selected.passouTriagem ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>Triagem {selected.passouTriagem ? 'realizada' : 'pendente'}</span>
                  </div>
                  {selected.triagemEm && (
                    <div className="mt-4 rounded-lg border border-emerald-100 bg-emerald-50/60 p-3">
                      <p className="text-sm font-semibold text-emerald-900">Dados da triagem</p>
                      <p className="mt-1 text-sm text-emerald-800">{dateTimeBR(selected.triagemEm)} · {selected.triagemResponsavel || 'Responsável não informado'}</p>
                      {selected.triagemObservacao && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{selected.triagemObservacao}</p>}
                    </div>
                  )}

                  <div className="mt-6 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-slate-800">Linha do tempo do paciente</h3>
                        <p className="text-xs text-slate-500">Eventos da fila, contatos, triagens, retificações e modalidades.</p>
                      </div>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">Histórico somente para consulta</span>
                    </div>
                    <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
                      <label className="text-xs font-medium text-slate-600">Tipo de evento
                        <select value={timelineType} onChange={(event) => setTimelineType(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm">
                          <option value="">Todos os eventos</option>
                          <option value="ENTRADA">Entrada na fila</option>
                          <option value="SITUACAO">Alteração de situação</option>
                          <option value="ACOMPANHAMENTO">Acompanhamento</option>
                          <option value="CONTATO">Tentativa de contato</option>
                          <option value="TRIAGEM">Triagem</option>
                          <option value="RETIFICACAO">Retificação</option>
                          <option value="MODALIDADE">Modalidade CEPSI</option>
                        </select>
                      </label>
                      <label className="text-xs font-medium text-slate-600">De
                        <input type="date" value={timelineFrom} onChange={(event) => setTimelineFrom(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm" />
                      </label>
                      <label className="text-xs font-medium text-slate-600">Até
                        <input type="date" value={timelineTo} onChange={(event) => setTimelineTo(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm" />
                      </label>
                      <div className="flex justify-end gap-2 sm:col-span-3">
                        <button type="button" onClick={() => { setTimelineType(''); setTimelineFrom(''); setTimelineTo(''); }} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600">Limpar filtros</button>
                        <button type="button" disabled={timelineLoading || Boolean(timelineFrom && timelineTo && timelineFrom > timelineTo)} onClick={() => void loadTimeline(selected.id, 1, false)} className="rounded-lg bg-[#075078] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Aplicar filtros</button>
                      </div>
                    </div>
                    {timelineLoading && timeline.length === 0 ? (
                      <div className="py-8 text-center text-sm text-slate-500"><RefreshCw size={16} className="mr-2 inline animate-spin" />Carregando eventos...</div>
                    ) : timeline.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-slate-200 p-5 text-center text-sm text-slate-500">Nenhum evento encontrado para os filtros selecionados.</p>
                    ) : (
                      <div className="relative space-y-3 before:absolute before:bottom-3 before:left-[13px] before:top-3 before:w-px before:bg-slate-200">
                        {timeline.map((event) => (
                          <article key={event.id} className="relative ml-0 flex gap-3">
                            <span className="z-10 mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full border-2 border-sky-700 bg-white ring-4 ring-white" />
                            <div className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white p-3">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div><p className="text-sm font-semibold text-slate-800">{event.titulo}</p><p className="mt-0.5 text-xs text-slate-500">{event.tipo}</p></div>
                                <time className="text-xs text-slate-500">{dateTimeBR(event.createdAt)}</time>
                              </div>
                              {event.autorNome ? <p className="mt-2 text-xs text-slate-600">Registrado por: {event.autorNome}</p> : event.autorId ? <p className="mt-2 text-xs text-slate-600">Autoria identificada pelo usuário ID {event.autorId}</p> : <p className="mt-2 text-xs text-amber-700">Autor não registrado (registro legado)</p>}
                              {(event.anterior || event.novo) && <p className="mt-2 break-words text-sm text-slate-700"><span className="text-slate-500">Anterior:</span> {event.anterior || '—'}<br /><span className="text-slate-500">Novo:</span> {event.novo || '—'}</p>}
                              {event.descricao && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-600">{event.descricao}</p>}
                              {event.justificativa && event.justificativa !== event.descricao && <p className="mt-2 whitespace-pre-wrap text-xs text-slate-500">Justificativa: {event.justificativa}</p>}
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                    {timelinePage < timelinePages && <div className="flex justify-center"><button type="button" disabled={timelineLoading} onClick={() => void loadTimeline(selected.id, timelinePage + 1, true)} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">{timelineLoading ? 'Carregando...' : 'Carregar mais eventos'}</button></div>}
                  </div>
                  <div className="mt-5 flex justify-end border-t border-slate-100 pt-3">
                    <button type="button" onClick={closeModal} className={`${button} border border-slate-200 text-slate-700 hover:bg-slate-50`}>Fechar histórico</button>
                  </div>
                </>
              )
            )}

            {modal === 'contact' && (
              <form onSubmit={saveContact} className="mt-5 space-y-4">
                <label className="block text-sm font-semibold">Data do contato<input required type="date" max={today()} className={input} value={contact.dataContato} onChange={(event) => setContact((current) => ({ ...current, dataContato: event.target.value, proximoContatoEm: current.proximoContatoEm && current.proximoContatoEm < event.target.value ? '' : current.proximoContatoEm }))} /></label>
                <label className="block text-sm font-semibold">Resultado<select className={input} value={contact.resultado} onChange={(event) => setContact((current) => ({ ...current, resultado: event.target.value, proximoContatoEm: event.target.value === 'DESISTIU' ? '' : current.proximoContatoEm }))}>{RESULTADOS.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
                {contact.resultado === 'DESISTIU' && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Ao registrar desistência, o sistema encerrará automaticamente esta entrada na fila.</p>}
                <label className="block text-sm font-semibold">Observação<textarea rows={3} className={input} value={contact.observacao} onChange={(event) => setContact((current) => ({ ...current, observacao: event.target.value }))} placeholder="Registre informações relevantes do contato" /></label>
                <label className="block text-sm font-semibold">Agendar próximo contato (opcional)<input type="date" min={contact.dataContato} disabled={contact.resultado === 'DESISTIU'} className={`${input} disabled:bg-slate-100`} value={contact.proximoContatoEm} onChange={(event) => setContact((current) => ({ ...current, proximoContatoEm: event.target.value }))} /></label>
                <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                  <button type="button" onClick={closeModal} disabled={saving} className={`${button} border border-slate-200 text-slate-600 hover:bg-slate-50`}>Cancelar</button>
                  <button disabled={saving} className={`${button} bg-[#075078] text-white hover:bg-[#063d5d]`}>{saving ? 'Salvando...' : 'Registrar contato'}</button>
                </div>
              </form>
            )}

            {modal === 'status' && (
              <form onSubmit={saveStatus} className="mt-5 space-y-4">
                <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700"><span className="font-semibold">Situação atual:</span> {label(selected.situacao)}</div>
                <label className="block text-sm font-semibold">Nova situação<select required className={input} value={nextStatus} onChange={(event) => { setNextStatus(event.target.value); setReason(''); setModalError(''); }}>
                  <option value="" disabled>Selecione a nova situação</option>
                  {SITUACOES_EDITAVEIS.filter(([value]) => selected.passouTriagem || !['AGUARDANDO_VAGA', 'EM_ATENDIMENTO'].includes(value)).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                </select></label>
                {TERMINAIS.includes(nextStatus) && <label className="block text-sm font-semibold">Motivo obrigatório<textarea required rows={3} className={input} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Informe o motivo do encerramento ou encaminhamento" /></label>}
                {nextStatus === selected.situacao && <p className="text-xs text-amber-700">Escolha uma situação diferente da atual para salvar.</p>}
                <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                  <button type="button" onClick={closeModal} disabled={saving} className={`${button} border border-slate-200 text-slate-600 hover:bg-slate-50`}>Cancelar</button>
                  <button disabled={saving || !nextStatus || nextStatus === selected.situacao || (TERMINAIS.includes(nextStatus) && !reason.trim())} className={`${button} bg-[#075078] text-white hover:bg-[#063d5d]`}>{saving ? 'Salvando...' : 'Salvar situação'}</button>
                </div>
              </form>
            )}

            {modal === 'followup' && (
              <form onSubmit={saveFollowup} className="mt-5 space-y-4">
                <p className="text-sm text-slate-500">Defina quem acompanha este registro e quando deverá ocorrer o próximo contato. Para remover o agendamento, deixe a data vazia.</p>
                <div className="relative">
                  <label htmlFor="followup-responsavel" className="block text-sm font-semibold">Responsável pelo acompanhamento</label>
                  <input id="followup-responsavel" role="combobox" aria-controls="followup-responsavel-listbox" autoComplete="off" className={input} value={followup.responsavelNome} onFocus={() => setStaffDropdownOpen(true)} onChange={(event) => { setFollowup((current) => ({ ...current, responsavelNome: event.target.value })); setStaffDropdownOpen(true); }} placeholder="Digite para buscar um funcionário" aria-autocomplete="list" aria-expanded={staffDropdownOpen} />
                  {staffDropdownOpen && (
                    <div id="followup-responsavel-listbox" role="listbox" aria-label="Funcionários encontrados" className="absolute z-20 mt-1 max-h-52 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                      {staffLoading ? (
                        <p className="px-3 py-2 text-sm text-slate-500">Carregando funcionários...</p>
                      ) : matchingFollowupStaff.length ? matchingFollowupStaff.map((person) => (
                        <button key={person.id} type="button" role="option" aria-selected={followup.responsavelNome === person.nome} onMouseDown={(event) => event.preventDefault()} onClick={() => { setFollowup((current) => ({ ...current, responsavelNome: person.nome })); setStaffDropdownOpen(false); }} className="block w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-sky-50 focus:bg-sky-50">
                          <span className="block font-medium">{person.nome}</span>
                          {person.funcoes?.length ? <span className="text-xs text-slate-500">{person.funcoes.join(' · ')}</span> : null}
                        </button>
                      )) : (
                        <p className="px-3 py-2 text-sm text-slate-500">Nenhum funcionário encontrado.</p>
                      )}
                    </div>
                  )}
                  <p className="mt-1 text-xs font-normal text-slate-500">Selecione uma pessoa da lista ou informe outro nome.</p>
                </div>
                <label className="block text-sm font-semibold">Próximo contato previsto<input type="date" min={today()} className={input} value={followup.proximoContatoEm} onChange={(event) => setFollowup((current) => ({ ...current, proximoContatoEm: event.target.value }))} /></label>
                <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                  <button type="button" onClick={closeModal} disabled={saving} className={`${button} border border-slate-200 text-slate-600 hover:bg-slate-50`}>Cancelar</button>
                  <button disabled={saving} className={`${button} bg-[#075078] text-white hover:bg-[#063d5d]`}>{saving ? 'Salvando...' : 'Salvar acompanhamento'}</button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

export default function FilaEsperaPage() {
  return (
    <PermissionGuard modulo="FILA_ESPERA" acao="VISUALIZAR">
      <FilaEsperaContent />
    </PermissionGuard>
  );
}
