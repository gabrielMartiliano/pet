'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  RefreshCw,
  ClipboardCheck,
  Clock3,
  Users,
  ArrowUpRight,
  CalendarDays,
  X,
  CheckCircle2,
  AlertCircle,
  UserRound,
  ChevronRight,
} from 'lucide-react';

type TeamFunction = 'COORDENADOR' | 'SUPERVISOR' | 'ESTAGIARIO' | 'RECEPCAO';
type TeamMember = { id: number; nome: string; accessRole: 'ADMIN' | 'USUARIO'; funcoes: TeamFunction[] };
type Modality =
  | 'AVALIACAO_PSICOLOGICA'
  | 'PSICOTERAPIA_INDIVIDUAL'
  | 'PSICOTERAPIA_GRUPO';
type Outcome = 'PERMANECE_CEPSI' | 'ENCAMINHAMENTO_EXTERNO';

type UserRef = { id: number; nome: string; accessRole?: string; funcoes?: TeamFunction[] } | null;
type InternalReferral = {
  id: string;
  estagiarioId?: number | null;
  supervisorId?: number | null;
  estagiariosIds?: number[];
  estagiariosNomesSnapshot?: string[];
  supervisoresIds?: number[];
  supervisoresNomesSnapshot?: string[];
  modalidade: Modality;
  situacao: string;
  estagiario?: UserRef;
  supervisor?: UserRef;
  estagiarioNomeSnapshot?: string | null;
  supervisorNomeSnapshot?: string | null;
};
type Triage = {
  id: string;
  dataTriagem: string;
  responsavelNome: string;
  resultado: Outcome;
  servicoDestino?: string | null;
  motivoEncaminhamento?: string | null;
  observacao?: string | null;
  responsavel?: UserRef;
  encaminhamentos?: InternalReferral[];
};
type Patient = {
  id: string;
  nomeCompleto: string;
  nomeSocial?: string | null;
  cpf?: string | null;
  telefoneCelular?: string | null;
  telefone?: string | null;
  demanda?: string | null;
  descricaoQueixa?: string | null;
  tipoAtendimento?: string | null;
  disponibilidadeHorario?: string | null;
  dataNascimento?: string | null;
  nomeResponsavel?: string | null;
  telefoneResponsavel?: string | null;
  necessidadesEspecificas?: string | null;
  contatoRedeApoio?: string | null;
};
type QueueEntry = {
  id: string;
  dataEntrada: string;
  situacao: string;
  passouTriagem: boolean;
  paciente: Patient;
  triagens?: Triage[];
  proximoContatoEm?: string | null;
};
type QueueHistoryEvent = {
  id: string;
  situacao: string;
  motivo?: string | null;
  createdAt: string;
  autorNome?: string | null;
  campo?: string | null;
  valorAnterior?: string | null;
  valorNovo?: string | null;
};
type ContactAttempt = {
  id: string;
  dataContato: string;
  resultado: string;
  observacao?: string | null;
  proximoContatoEm?: string | null;
};
type QueueEntryDetails = QueueEntry & {
  historico?: QueueHistoryEvent[];
  tentativas?: ContactAttempt[];
  dataSaida?: string | null;
  motivoSaida?: string | null;
};
type StageTimelineEvent = {
  id: string;
  date: string;
  title: string;
  description?: string | null;
  author?: string | null;
  category: 'entrada' | 'triagem' | 'historico' | 'contato';
};
type TabKey = 'pendentes' | 'cepsi' | 'externos' | 'historico';
type Allocation = { estagiariosIds: string[]; supervisoresIds: string[] };

const API_URL = process.env.NEXT_PUBLIC_BACKEND_URL;
const MODALITIES: { value: Modality; label: string; description: string }[] = [
  {
    value: 'AVALIACAO_PSICOLOGICA',
    label: 'Avaliação psicológica',
    description: 'Etapa de avaliação antes da definição do acompanhamento.',
  },
  {
    value: 'PSICOTERAPIA_INDIVIDUAL',
    label: 'Psicoterapia individual / Psicanálise',
    description: 'Acompanhamento individual.',
  },
  {
    value: 'PSICOTERAPIA_GRUPO',
    label: 'Psicoterapia em grupo',
    description: 'Acompanhamento em modalidade grupal.',
  },
];
const TERMINAL = ['DESISTIU', 'FINALIZADO', 'CANCELADO', 'ENCAMINHADO_OUTRO_SERVICO'];

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function toApiDate(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return undefined;
  return new Date(year, month - 1, day, 12, 0, 0).toISOString();
}
function parseDate(value?: string | null) {
  if (!value) return null;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T12:00:00`)
    : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}
function dateBR(value?: string | null) {
  const d = parseDate(value);
  return d ? d.toLocaleDateString('pt-BR') : '—';
}
function dateTimeBR(value?: string | null) {
  const d = parseDate(value);
  return d
    ? `${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
    : 'Data não informada';
}
function situationLabel(value?: string | null) {
  const labels: Record<string, string> = {
    AGUARDANDO_TRIAGEM: 'Aguardando triagem',
    TRIAGEM_REALIZADA: 'Triagem realizada',
    AGUARDANDO_VAGA: 'Aguardando vaga/equipe',
    AGUARDANDO_ATENDIMENTO: 'Aguardando atendimento',
    EM_ATENDIMENTO: 'Em atendimento',
    ENCAMINHADO_OUTRO_SERVICO: 'Encaminhado para outro serviço',
    DESISTIU: 'Desistência registrada',
    FINALIZADO: 'Atendimento finalizado',
    CANCELADO: 'Registro cancelado',
    PERMANECE_CEPSI: 'Permanece no CEPSI',
    ENCAMINHAMENTO_EXTERNO: 'Encaminhamento externo',
  };
  return value ? labels[value] || value.replace(/_/g, ' ').toLocaleLowerCase('pt-BR') : 'Situação não informada';
}
function contactResultLabel(value: string) {
  const labels: Record<string, string> = {
    ATENDEU: 'Contato realizado',
    NAO_ATENDEU: 'Não atendeu',
    RETORNAR_DEPOIS: 'Solicitou retorno',
    DESISTIU: 'Desistiu',
    NUMERO_INVALIDO: 'Número inválido',
    OUTRO: 'Outro resultado',
  };
  return labels[value] || value.replace(/_/g, ' ');
}
function daysWaiting(value: string) {
  const start = parseDate(value);
  if (!start) return 0;
  const today = new Date();
  const a = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
  const b = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  return Math.max(0, Math.floor((b - a) / 86400000));
}
function displayName(patient?: Patient) {
  return patient?.nomeSocial?.trim() || patient?.nomeCompleto || 'Paciente sem nome';
}
function lastTriage(entry: QueueEntry) {
  return [...(entry.triagens ?? [])].sort(
    (a, b) => new Date(b.dataTriagem).getTime() - new Date(a.dataTriagem).getTime(),
  )[0];
}
function modalityLabel(value: Modality) {
  return MODALITIES.find((item) => item.value === value)?.label ?? value;
}
function unwrap<T>(body: any): T[] {
  if (Array.isArray(body)) return body as T[];
  if (Array.isArray(body?.data)) return body.data as T[];
  return [];
}

type SearchableMultiSelectProps = {
  label: string;
  placeholder: string;
  people: TeamMember[];
  selectedIds: string[];
  onToggle: (id: number) => void;
  emptyMessage: string;
};

function SearchableMultiSelect({
  label,
  placeholder,
  people,
  selectedIds,
  onToggle,
  emptyMessage,
}: SearchableMultiSelectProps) {
  const [query, setQuery] = useState('');
  const normalizedQuery = query.trim().toLocaleLowerCase('pt-BR');
  const filteredPeople = people.filter((person) =>
    person.nome.toLocaleLowerCase('pt-BR').includes(normalizedQuery),
  );
  const selectedPeople = selectedIds
    .map((id) => people.find((person) => String(person.id) === id))
    .filter((person): person is TeamMember => Boolean(person));

  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-xs font-semibold text-slate-600">
        {label} <span className="font-normal text-slate-400">({selectedIds.length} selecionado(s))</span>
      </legend>

      <div className="rounded-lg border border-slate-200 bg-white p-2">
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-700 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
          />
        </div>

        {selectedPeople.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Pessoas selecionadas">
            {selectedPeople.map((person) => (
              <span key={person.id} className="inline-flex max-w-full items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-800">
                <span className="truncate">{person.nome}</span>
                <button
                  type="button"
                  onClick={() => onToggle(person.id)}
                  className="rounded-full p-0.5 hover:bg-sky-100"
                  aria-label={`Remover ${person.nome}`}
                  title={`Remover ${person.nome}`}
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="mt-2 max-h-44 overflow-y-auto border-t border-slate-100 pt-1" role="group" aria-label={label}>
          {filteredPeople.length > 0 ? filteredPeople.map((person) => {
            const checked = selectedIds.includes(String(person.id));
            return (
              <label key={person.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-xs text-slate-700 hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggle(person.id)}
                  className="h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-500"
                />
                <span className="min-w-0 flex-1 truncate">{person.nome}</span>
                {checked && <CheckCircle2 size={14} className="shrink-0 text-sky-700" />}
              </label>
            );
          }) : (
            <p className="px-2 py-3 text-xs text-slate-500">
              {people.length === 0 ? emptyMessage : 'Nenhuma pessoa encontrada para essa pesquisa.'}
            </p>
          )}
        </div>
      </div>
    </fieldset>
  );
}

export default function GestaoTriagensPage() {
  const [entries, setEntries] = useState<QueueEntry[]>([]);
  const [coordinators, setCoordinators] = useState<TeamMember[]>([]);
  const [supervisors, setSupervisors] = useState<TeamMember[]>([]);
  const [interns, setInterns] = useState<TeamMember[]>([]);
  const [currentUserFunctions, setCurrentUserFunctions] = useState<TeamFunction[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<TabKey>('pendentes');
  const [selected, setSelected] = useState<QueueEntry | null>(null);
  const [modalError, setModalError] = useState('');
  const [dataTriagem, setDataTriagem] = useState(localToday());
  const [responsavelId, setResponsavelId] = useState('');
  const [resultado, setResultado] = useState<Outcome>('PERMANECE_CEPSI');
  const [modalidades, setModalidades] = useState<Modality[]>([]);
  const [alocacoes, setAlocacoes] = useState<Record<Modality, Allocation>>({
    AVALIACAO_PSICOLOGICA: { estagiariosIds: [], supervisoresIds: [] },
    PSICOTERAPIA_INDIVIDUAL: { estagiariosIds: [], supervisoresIds: [] },
    PSICOTERAPIA_GRUPO: { estagiariosIds: [], supervisoresIds: [] },
  });
  const [servicoDestino, setServicoDestino] = useState('');
  const [motivoEncaminhamento, setMotivoEncaminhamento] = useState('');
  const [observacao, setObservacao] = useState('');
  const [editingReferral, setEditingReferral] = useState<{ entry: QueueEntry; referral: InternalReferral } | null>(null);
  const [assignedInternId, setAssignedInternId] = useState('');
  const [assignedSupervisorId, setAssignedSupervisorId] = useState('');
  const [assignmentSaving, setAssignmentSaving] = useState(false);
  const [teamCompatibility, setTeamCompatibility] = useState<any>(null);
  const [teamCompatibilityLoading, setTeamCompatibilityLoading] = useState(false);
  const [teamCompatibilityError, setTeamCompatibilityError] = useState('');
  const [stageDetails, setStageDetails] = useState<QueueEntryDetails | null>(null);
  const [stageLoading, setStageLoading] = useState(false);
  const [stageError, setStageError] = useState('');
  const [retificationTarget, setRetificationTarget] = useState<Triage | null>(null);
  const [retificationDestination, setRetificationDestination] = useState('');
  const [retificationReason, setRetificationReason] = useState('');
  const [retificationJustification, setRetificationJustification] = useState('');
  const [retificationSaving, setRetificationSaving] = useState(false);
  const [retificationError, setRetificationError] = useState('');
  const [editingModalitiesEntry, setEditingModalitiesEntry] = useState<QueueEntryDetails | null>(null);
  const [selectedModalities, setSelectedModalities] = useState<Modality[]>([]);
  const [modalitiesSaving, setModalitiesSaving] = useState(false);
  const [modalitiesError, setModalitiesError] = useState('');

  const request = useCallback(async (path: string, init?: RequestInit) => {
    if (!API_URL) throw new Error('NEXT_PUBLIC_BACKEND_URL não foi configurada.');
    const response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
      credentials: 'include',
    });
    const raw = await response.text();
    let body: any = null;
    if (raw) {
      try {
        body = JSON.parse(raw);
      } catch {
        throw new Error('O servidor retornou uma resposta inválida.');
      }
    }
    if (!response.ok) {
      const message = Array.isArray(body?.message)
        ? body.message.join(', ')
        : body?.message;
      throw new Error(message || `Erro ${response.status}`);
    }
    return body;
  }, []);

  useEffect(() => {
    if (!editingReferral || !assignedInternId || !assignedSupervisorId) {
      setTeamCompatibility(null);
      setTeamCompatibilityError('');
      return;
    }
    let active = true;
    setTeamCompatibilityLoading(true);
    setTeamCompatibilityError('');
    request(`/agendamentos/compatibilidade-equipe?estagiariosIds=${encodeURIComponent(assignedInternId)}&supervisoresIds=${encodeURIComponent(assignedSupervisorId)}`)
      .then((data) => { if (active) setTeamCompatibility(data); })
      .catch((error) => { if (active) { setTeamCompatibility(null); setTeamCompatibilityError(error instanceof Error ? error.message : 'Não foi possível consultar os horários da equipe.'); } })
      .finally(() => { if (active) setTeamCompatibilityLoading(false); });
    return () => { active = false; };
  }, [editingReferral, assignedInternId, assignedSupervisorId, request]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [queueResponse, coordinatorResponse, supervisorResponse, internResponse, sessionResponse] = await Promise.all([
        request('/fila-espera?limit=100'),
        request('/fila-espera/equipe?funcao=COORDENADOR'),
        request('/fila-espera/equipe?funcao=SUPERVISOR'),
        request('/fila-espera/equipe?funcao=ESTAGIARIO'),
        request('/auth/me'),
      ]);
      setEntries(unwrap<QueueEntry>(queueResponse));
      setCoordinators(unwrap<TeamMember>(coordinatorResponse));
      setSupervisors(unwrap<TeamMember>(supervisorResponse));
      setInterns(unwrap<TeamMember>(internResponse));
      setCurrentUserFunctions(sessionResponse?.user?.funcoes ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível carregar as triagens.');
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => { void load(); }, [load]);

  const pendingCount = entries.filter((e) => e.situacao === 'AGUARDANDO_TRIAGEM').length;
  const internalEntries = entries.filter((e) =>
    lastTriage(e)?.resultado === 'PERMANECE_CEPSI' && !TERMINAL.includes(e.situacao),
  );
  const externalEntries = entries.filter((e) =>
    lastTriage(e)?.resultado === 'ENCAMINHAMENTO_EXTERNO' || e.situacao === 'ENCAMINHADO_OUTRO_SERVICO',
  );
  const waitingSlots = internalEntries.reduce((total, entry) =>
    total + (entry.triagens ?? []).flatMap((triage) => triage.encaminhamentos ?? [])
      .filter((referral) => referral.situacao === 'AGUARDANDO_VAGA').length, 0);

  function openAssignment(entry: QueueEntry, referral: InternalReferral) {
    setEditingReferral({ entry, referral });
    setAssignedInternId(String(referral.estagiario?.id ?? referral.estagiarioId ?? ''));
    setAssignedSupervisorId(String(referral.supervisor?.id ?? referral.supervisorId ?? ''));
  }

  async function openStage(entry: QueueEntry) {
    setStageDetails(null);
    setStageError('');
    setStageLoading(true);
    try {
      // A listagem traz apenas um resumo; esta rota retorna o histórico completo.
      const response = await request(`/fila-espera/${encodeURIComponent(entry.id)}`);
      setStageDetails((response?.data ?? response) as QueueEntryDetails);
    } catch (e) {
      setStageError(e instanceof Error ? e.message : 'Não foi possível carregar o andamento deste paciente.');
    } finally {
      setStageLoading(false);
    }
  }

  function openModalitiesEditor(entry: QueueEntryDetails) {
    const triage = lastTriage(entry);
    if (!triage || triage.resultado !== 'PERMANECE_CEPSI') return;
    setEditingModalitiesEntry(entry);
    setSelectedModalities((triage.encaminhamentos ?? [])
      .filter((referral) => referral.situacao !== 'CANCELADO')
      .map((referral) => referral.modalidade));
    setModalitiesError('');
  }

  async function saveModalities(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingModalitiesEntry) return;
    if (!selectedModalities.length) {
      setModalitiesError('Mantenha pelo menos uma modalidade vinculada ao CEPSI.');
      return;
    }
    const triage = lastTriage(editingModalitiesEntry);
    if (!triage) return;
    try {
      setModalitiesSaving(true);
      const activeRefs = (triage.encaminhamentos ?? []).filter((referral) => referral.situacao !== 'CANCELADO');
      const payload = selectedModalities.map((modalidade) => {
        const existing = activeRefs.find((referral) => referral.modalidade === modalidade);
        return {
          modalidade,
          estagiariosIds: existing?.estagiariosIds?.length ? existing.estagiariosIds : (existing?.estagiario?.id ?? existing?.estagiarioId) ? [existing?.estagiario?.id ?? existing?.estagiarioId as number] : [],
          supervisoresIds: existing?.supervisoresIds?.length ? existing.supervisoresIds : (existing?.supervisor?.id ?? existing?.supervisorId) ? [existing?.supervisor?.id ?? existing?.supervisorId as number] : [],
        };
      });
      await request(`/fila-espera/${encodeURIComponent(editingModalitiesEntry.id)}/triagem/modalidades`, {
        method: 'PATCH',
        body: JSON.stringify({ encaminhamentos: payload }),
      });
      const response = await request(`/fila-espera/${encodeURIComponent(editingModalitiesEntry.id)}`);
      setStageDetails((response?.data ?? response) as QueueEntryDetails);
      setEditingModalitiesEntry(null);
      setSuccess('Modalidades atualizadas. A decisão original da triagem foi preservada.');
      await load();
    } catch (e) {
      setModalitiesError(e instanceof Error ? e.message : 'Não foi possível atualizar as modalidades.');
    } finally {
      setModalitiesSaving(false);
    }
  }

  function closeStage() {
    if (stageLoading || retificationSaving) return;
    setStageDetails(null);
    setStageError('');
    setRetificationTarget(null);
    setRetificationError('');
  }

  function openRetification(triage: Triage) {
    setRetificationTarget(triage);
    setRetificationDestination(triage.servicoDestino || '');
    setRetificationReason(triage.motivoEncaminhamento || '');
    setRetificationJustification('');
    setRetificationError('');
  }

  async function saveRetification(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!stageDetails || !retificationTarget) return;
    setRetificationError('');
    if (!retificationJustification.trim()) {
      setRetificationError('Informe a justificativa da retificação.');
      return;
    }
    try {
      setRetificationSaving(true);
      await request(`/fila-espera/${encodeURIComponent(stageDetails.id)}/triagem/retificar`, {
        method: 'PATCH',
        body: JSON.stringify({
          servicoDestino: retificationDestination.trim(),
          motivoEncaminhamento: retificationReason.trim(),
          motivoRetificacao: retificationJustification.trim(),
        }),
      });
      const response = await request(`/fila-espera/${encodeURIComponent(stageDetails.id)}`);
      setStageDetails((response?.data ?? response) as QueueEntryDetails);
      setRetificationTarget(null);
      setSuccess('Retificação registrada. O conteúdo anterior foi preservado no histórico.');
    } catch (e) {
      setRetificationError(e instanceof Error ? e.message : 'Não foi possível retificar o encaminhamento.');
    } finally {
      setRetificationSaving(false);
    }
  }

  function closeAssignment() {
    if (!assignmentSaving) setEditingReferral(null);
  }

  async function saveAssignment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingReferral) return;
    if (Boolean(assignedInternId) !== Boolean(assignedSupervisorId)) {
      setError('Selecione estagiário e supervisor juntos, ou limpe os dois campos.');
      return;
    }
    if (assignedInternId && assignedSupervisorId) {
      try {
        const compatibility = await request(`/agendamentos/compatibilidade-equipe?estagiariosIds=${encodeURIComponent(assignedInternId)}&supervisoresIds=${encodeURIComponent(assignedSupervisorId)}`);
        if (!compatibility?.possuiHorarioComum) {
          setError('A equipe selecionada não possui nenhum horário de trabalho em comum. Ajuste as jornadas ou escolha outros profissionais.');
          return;
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Não foi possível validar a disponibilidade simultânea da equipe.');
        return;
      }
    }
    try {
      setAssignmentSaving(true);
      await request(`/fila-espera/encaminhamentos/${encodeURIComponent(editingReferral.referral.id)}/equipe`, {
        method: 'PATCH',
        body: JSON.stringify({
          estagiarioId: assignedInternId ? Number(assignedInternId) : null,
          supervisorId: assignedSupervisorId ? Number(assignedSupervisorId) : null,
        }),
      });
      setEditingReferral(null);
      setSuccess('Equipe do encaminhamento atualizada.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível atualizar a equipe.');
    } finally {
      setAssignmentSaving(false);
    }
  }

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR');
    return entries.filter((entry) => {
      const triage = lastTriage(entry);
      const patientText = [
        entry.paciente?.nomeCompleto,
        entry.paciente?.nomeSocial,
        entry.paciente?.cpf,
        entry.paciente?.telefoneCelular,
        entry.paciente?.telefone,
      ].filter(Boolean).join(' ').toLocaleLowerCase('pt-BR');
      const matchesSearch = !term || patientText.includes(term);
      const matchesTab = tab === 'pendentes'
        ? entry.situacao === 'AGUARDANDO_TRIAGEM'
        : tab === 'cepsi'
          ? triage?.resultado === 'PERMANECE_CEPSI' && !TERMINAL.includes(entry.situacao)
          : tab === 'externos'
            ? triage?.resultado === 'ENCAMINHAMENTO_EXTERNO' || entry.situacao === 'ENCAMINHADO_OUTRO_SERVICO'
            : TERMINAL.includes(entry.situacao) && entry.situacao !== 'ENCAMINHADO_OUTRO_SERVICO';
      return matchesSearch && matchesTab;
    });
  }, [entries, search, tab]);

  const stageTimeline = useMemo<StageTimelineEvent[]>(() => {
    if (!stageDetails) return [];

    const entryEvent: StageTimelineEvent = {
      id: `entrada-${stageDetails.id}`,
      date: stageDetails.dataEntrada,
      title: 'Paciente incluído na fila de espera',
      description: 'Cadastro da entrada na fila para acompanhamento pelo CEPSI.',
      category: 'entrada',
    };

    // A triagem é exibida a partir do registro clínico completo; remove-se
    // o evento-resumo correspondente do histórico para não duplicar a etapa.
    const historyEvents: StageTimelineEvent[] = (stageDetails.historico ?? [])
      .filter((item) => !['ENTRADA', 'TRIAGEM'].includes(item.campo || ''))
      .map((item) => {
        const title = item.campo === 'RETIFICACAO_TRIAGEM'
          ? 'Triagem externa retificada'
          : item.campo === 'EQUIPE'
          ? 'Equipe do encaminhamento atualizada'
          : item.campo === 'ACOMPANHAMENTO'
            ? 'Acompanhamento atualizado'
            : item.campo === 'SITUACAO'
              ? `Situação alterada: ${situationLabel(item.valorNovo || item.situacao)}`
              : 'Movimentação registrada';
        const values = item.valorAnterior || item.valorNovo
          ? `Anterior: ${item.valorAnterior || '—'} · Atual: ${item.valorNovo || '—'}`
          : null;
        return {
          id: `historico-${item.id}`,
          date: item.createdAt,
          title,
          description: item.motivo || values,
          author: item.autorNome,
          category: 'historico' as const,
        };
      });

    const triageEvents: StageTimelineEvent[] = (stageDetails.triagens ?? []).map((triage) => ({
      id: `triagem-${triage.id}`,
      date: triage.dataTriagem,
      title: triage.resultado === 'PERMANECE_CEPSI'
        ? 'Triagem concluída — permanece no CEPSI'
        : 'Triagem concluída — encaminhamento externo',
      description: triage.resultado === 'ENCAMINHAMENTO_EXTERNO'
        ? `Destino: ${triage.servicoDestino || 'Não informado'}. ${triage.motivoEncaminhamento || ''}`.trim()
        : `Modalidades: ${(triage.encaminhamentos ?? []).map((referral) => modalityLabel(referral.modalidade)).join(', ') || 'Não informadas'}.`,
      author: triage.responsavelNome,
      category: 'triagem' as const,
    }));

    const contactEvents: StageTimelineEvent[] = (stageDetails.tentativas ?? []).map((attempt) => ({
      id: `contato-${attempt.id}`,
      date: attempt.dataContato,
      title: `Tentativa de contato: ${contactResultLabel(attempt.resultado)}`,
      description: attempt.observacao || (attempt.proximoContatoEm ? `Próximo contato previsto para ${dateBR(attempt.proximoContatoEm)}.` : null),
      category: 'contato' as const,
    }));

    return [entryEvent, ...historyEvents, ...triageEvents, ...contactEvents]
      .filter((event) => Boolean(parseDate(event.date)))
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [stageDetails]);

  function openTriage(entry: QueueEntry) {
    setSelected(entry);
    setModalError('');
    setDataTriagem(localToday());
    setResponsavelId('');
    setResultado('PERMANECE_CEPSI');
    setModalidades([]);
    setAlocacoes({
      AVALIACAO_PSICOLOGICA: { estagiariosIds: [], supervisoresIds: [] },
      PSICOTERAPIA_INDIVIDUAL: { estagiariosIds: [], supervisoresIds: [] },
      PSICOTERAPIA_GRUPO: { estagiariosIds: [], supervisoresIds: [] },
    });
    setServicoDestino('');
    setMotivoEncaminhamento('');
    setObservacao('');
  }

  function closeModal() {
    if (saving) return;
    setSelected(null);
    setModalError('');
  }

  function toggleModality(value: Modality) {
    setModalidades((current) => current.includes(value)
      ? current.filter((item) => item !== value)
      : [...current, value]);
  }

  function toggleAllocation(modality: Modality, field: keyof Allocation, id: number) {
    setAlocacoes((current) => {
      const values = current[modality][field];
      return { ...current, [modality]: { ...current[modality], [field]: values.includes(String(id)) ? values.filter((value) => value !== String(id)) : [...values, String(id)] } };
    });
  }

  async function saveTriage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setModalError('');

    if (!responsavelId) {
      setModalError('Selecione o coordenador ou supervisor responsável pela triagem.');
      return;
    }
    if (resultado === 'PERMANECE_CEPSI' && modalidades.length === 0) {
      setModalError('Selecione pelo menos uma modalidade para permanência no CEPSI.');
      return;
    }
    if (resultado === 'ENCAMINHAMENTO_EXTERNO' && !servicoDestino.trim()) {
      setModalError('Informe o serviço de destino.');
      return;
    }
    if (resultado === 'ENCAMINHAMENTO_EXTERNO' && !motivoEncaminhamento.trim()) {
      setModalError('Informe o motivo do encaminhamento.');
      return;
    }

    for (const modality of modalidades) {
      const allocation = alocacoes[modality];
      if (Boolean(allocation.estagiariosIds.length) !== Boolean(allocation.supervisoresIds.length)) {
        setModalError(`Na modalidade "${modalityLabel(modality)}", selecione ao menos um estagiário e um supervisor, ou deixe ambos os grupos sem designação.`);
        return;
      }
    }

    // Antes de gravar a triagem, exige ao menos uma faixa semanal comum entre
    // todos os estagiários e supervisores designados para cada modalidade.
    for (const modality of modalidades) {
      const allocation = alocacoes[modality];
      if (allocation.estagiariosIds.length && allocation.supervisoresIds.length) {
        try {
          const compatibility = await request(`/agendamentos/compatibilidade-equipe?estagiariosIds=${encodeURIComponent(allocation.estagiariosIds.join(','))}&supervisoresIds=${encodeURIComponent(allocation.supervisoresIds.join(','))}`);
          if (!compatibility?.possuiHorarioComum) {
            setModalError(`A equipe de ${modalityLabel(modality)} não possui horário de trabalho simultâneo. Ajuste as jornadas ou altere os integrantes.`);
            return;
          }
        } catch (e) {
          setModalError(e instanceof Error ? e.message : `Não foi possível validar a equipe de ${modalityLabel(modality)}.`);
          return;
        }
      }
    }

    const payload = {
      dataTriagem: toApiDate(dataTriagem),
      responsavelId: Number(responsavelId),
      resultado,
      servicoDestino: resultado === 'ENCAMINHAMENTO_EXTERNO' ? servicoDestino.trim() : undefined,
      motivoEncaminhamento: resultado === 'ENCAMINHAMENTO_EXTERNO' ? motivoEncaminhamento.trim() : undefined,
      observacao: observacao.trim() || undefined,
      encaminhamentos: resultado === 'PERMANECE_CEPSI'
        ? modalidades.map((modalidade) => ({
            modalidade,
            estagiariosIds: alocacoes[modalidade].estagiariosIds.map(Number),
            supervisoresIds: alocacoes[modalidade].supervisoresIds.map(Number),
          }))
        : [],
    };

    try {
      setSaving(true);
      await request(`/fila-espera/${encodeURIComponent(selected.id)}/triagem`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setSelected(null);
      setSuccess('Triagem registrada. O paciente foi encaminhado para a próxima etapa.');
      await load();
      setTab(resultado === 'PERMANECE_CEPSI' ? 'cepsi' : 'externos');
    } catch (e) {
      setModalError(e instanceof Error ? e.message : 'Não foi possível registrar a triagem.');
    } finally {
      setSaving(false);
    }
  }

  const input = 'mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-sky-600 focus:ring-2 focus:ring-sky-100';
  const button = 'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50';
  const responsableOptions = Array.from(
    new Map([...coordinators, ...supervisors].map((person) => [person.id, person])).values(),
  );
  const canManageTeam = currentUserFunctions.includes('COORDENADOR');
  const responsibleFunctionsLabel = (person: TeamMember) =>
    [
      person.funcoes.includes('COORDENADOR') ? 'Coordenador' : null,
      person.funcoes.includes('SUPERVISOR') ? 'Supervisor' : null,
    ].filter(Boolean).join(' / ');

  const tabs: { key: TabKey; label: string; count: number }[] = [
    { key: 'pendentes', label: 'Aguardando triagem', count: pendingCount },
    { key: 'cepsi', label: 'Permanência no CEPSI', count: internalEntries.length },
    { key: 'externos', label: 'Encaminhados', count: externalEntries.length },
    { key: 'historico', label: 'Histórico encerrado', count: entries.filter((e) => TERMINAL.includes(e.situacao) && e.situacao !== 'ENCAMINHADO_OUTRO_SERVICO').length },
  ];

  return (
    <main className="min-h-full w-full bg-slate-50 p-3 md:p-6">
      <div className="mx-auto w-full max-w-[1500px] space-y-5">
        <header className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-sky-700">Gestão de atendimento</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Gestão das triagens</h1>
            <p className="mt-1 text-sm text-slate-500">Registre a avaliação, a decisão e o encaminhamento de cada paciente.</p>
          </div>
          <button type="button" onClick={() => void load()} disabled={loading} className={`${button} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}>
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Atualizar
          </button>
        </header>

        {error && <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={17} className="mt-0.5 shrink-0" />{error}</div>}
        {success && <div role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 size={17} />{success}<button type="button" className="ml-auto" onClick={() => setSuccess('')} aria-label="Fechar mensagem"><X size={16} /></button></div>}

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between text-sm text-slate-500">Aguardando triagem<ClipboardCheck size={18} className="text-amber-700" /></div><p className="mt-2 text-2xl font-bold text-slate-900">{pendingCount}</p></div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between text-sm text-slate-500">Permanência no CEPSI<Users size={18} className="text-sky-700" /></div><p className="mt-2 text-2xl font-bold text-slate-900">{internalEntries.length}</p></div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between text-sm text-slate-500">Aguardando vaga<Clock3 size={18} className="text-orange-700" /></div><p className="mt-2 text-2xl font-bold text-slate-900">{waitingSlots}</p></div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between text-sm text-slate-500">Encaminhados<ArrowUpRight size={18} className="text-indigo-700" /></div><p className="mt-2 text-2xl font-bold text-slate-900">{externalEntries.length}</p></div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h2 className="font-semibold text-slate-900">Fluxo de triagem</h2>
              <p className="text-xs text-slate-500">A triagem é registrada uma vez e a decisão move o paciente para a etapa correspondente.</p>
            </div>
            <div className="relative w-full xl:max-w-sm">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input className={`${input} mt-0 pl-9`} placeholder="Buscar paciente, CPF ou telefone" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>

          <div className="flex gap-1 overflow-x-auto border-b border-slate-100 px-4 pt-2">
            {tabs.map((item) => (
              <button key={item.key} type="button" onClick={() => setTab(item.key)} className={`whitespace-nowrap border-b-2 px-3 py-3 text-sm font-semibold transition ${tab === item.key ? 'border-sky-700 text-sky-800' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
                {item.label} <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{item.count}</span>
              </button>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Paciente</th>
                  <th className="px-4 py-3 font-semibold">Entrada na fila</th>
                  <th className="px-4 py-3 font-semibold">Tempo de espera</th>
                  <th className="px-4 py-3 font-semibold">Situação / decisão</th>
                  <th className="px-4 py-3 font-semibold">Modalidade</th>
                  <th className="px-4 py-3 text-right font-semibold">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-500">Carregando triagens...</td></tr>
                ) : filtered.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-12 text-center"><ClipboardCheck size={30} className="mx-auto mb-2 text-slate-300" /><p className="font-medium text-slate-600">Nenhum registro nesta etapa</p><p className="mt-1 text-xs text-slate-400">Quando houver pacientes nesta etapa, eles aparecerão aqui.</p></td></tr>
                ) : filtered.map((entry) => {
                  const triage = lastTriage(entry);
                  const modalities = triage?.encaminhamentos?.map((item) => modalityLabel(item.modalidade)).join(', ');
                  return (
                    <tr key={entry.id} className="transition hover:bg-slate-50/70">
                      <td className="px-4 py-3"><p className="font-semibold text-slate-800">{displayName(entry.paciente)}</p><p className="text-xs text-slate-400">{entry.paciente?.cpf || 'CPF não informado'} · {entry.paciente?.telefoneCelular || entry.paciente?.telefone || 'Sem telefone'}</p></td>
                      <td className="px-4 py-3 text-slate-600">{dateBR(entry.dataEntrada)}</td>
                      <td className="px-4 py-3"><span className={`font-semibold ${daysWaiting(entry.dataEntrada) >= 30 ? 'text-orange-700' : 'text-slate-800'}`}>{daysWaiting(entry.dataEntrada)} dia(s)</span></td>
                      <td className="px-4 py-3"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${!triage ? 'bg-amber-50 text-amber-800' : triage.resultado === 'PERMANECE_CEPSI' ? 'bg-sky-50 text-sky-800' : 'bg-indigo-50 text-indigo-800'}`}>{!triage ? 'Aguardando triagem' : triage.resultado === 'PERMANECE_CEPSI' ? 'Permanência no CEPSI' : 'Encaminhado'}</span><p className="mt-1 text-xs text-slate-500">{triage ? `Triagem em ${dateBR(triage.dataTriagem)}` : 'Ainda não avaliado'}</p></td>
                      <td className="px-4 py-3 text-slate-600">
                        {triage?.encaminhamentos?.length ? (
                          <div className="space-y-2">
                            {triage.encaminhamentos.map((referral) => {
                              const canEditTeam =
                                ['AGUARDANDO_VAGA', 'AGUARDANDO_ATENDIMENTO'].includes(referral.situacao) &&
                                !TERMINAL.includes(entry.situacao);
                              return (
                              <div key={referral.id} className="rounded-lg bg-slate-50 p-2">
                                <p className="font-medium text-slate-700">{modalityLabel(referral.modalidade)}</p>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {referral.estagiario?.nome || referral.estagiarioNomeSnapshot || 'Estagiário a definir'}
                                  {' · '}
                                  {referral.supervisor?.nome || referral.supervisorNomeSnapshot || 'Supervisor a definir'}
                                </p>
                                <span className="mt-1 inline-block text-[11px] text-slate-500">
                                  {referral.situacao === 'AGUARDANDO_VAGA' ? 'Aguardando equipe/vaga' : referral.situacao === 'AGUARDANDO_ATENDIMENTO' ? 'Equipe designada' : referral.situacao}
                                </span>
                                {canEditTeam && canManageTeam ? (
                                  <button type="button" onClick={() => openAssignment(entry, referral)} className="mt-1 block text-xs font-semibold text-sky-700 hover:text-sky-900">
                                    {referral.estagiario?.id && referral.supervisor?.id ? 'Alterar equipe' : 'Designar equipe'}
                                  </button>
                                ) : canEditTeam ? (
                                  <p className="mt-1 text-[11px] text-slate-400">Somente a coordenação pode alterar a equipe</p>
                                ) : (
                                  <p className="mt-1 text-[11px] text-slate-400">Designação bloqueada nesta etapa</p>
                                )}
                              </div>
                              );
                            })}
                          </div>
                        ) : modalities || triage?.servicoDestino || '—'}
                      </td>
                      <td className="px-4 py-3 text-right">{entry.situacao === 'AGUARDANDO_TRIAGEM' ? <button type="button" onClick={() => openTriage(entry)} className={`${button} bg-[#075078] text-white hover:bg-[#063d5d]`}><ClipboardCheck size={15} /> Realizar triagem</button> : <button type="button" onClick={() => void openStage(entry)} className={`${button} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}><ChevronRight size={15} /> Ver etapa</button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <div className="rounded-xl border border-sky-100 bg-sky-50/70 p-4 text-sm text-sky-900">
          <div className="flex items-start gap-2"><CalendarDays size={18} className="mt-0.5 shrink-0" /><p><strong>Regra do fluxo:</strong> a triagem define o destino do paciente. A permanência no CEPSI gera encaminhamentos internos por modalidade; a agenda será responsável por transformar a espera em atendimento agendado/em andamento.</p></div>
        </div>
      </div>

      {(stageLoading || stageError || stageDetails) && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/55 p-3 md:p-6"
          onMouseDown={(e) => { if (e.target === e.currentTarget) closeStage(); }}
        >
          <section className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="stage-title">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 md:px-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-sky-700">Acompanhamento do fluxo</p>
                <h2 id="stage-title" className="mt-1 text-xl font-bold text-slate-900">{stageDetails ? displayName(stageDetails.paciente) : stageError ? 'Não foi possível carregar a etapa' : 'Carregando etapa...'}</h2>
                {stageDetails && <p className="mt-1 text-xs text-slate-500">Entrada em {dateBR(stageDetails.dataEntrada)} · {daysWaiting(stageDetails.dataEntrada)} dia(s) na fila</p>}
              </div>
              <button type="button" onClick={closeStage} disabled={stageLoading} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50" aria-label="Fechar acompanhamento"><X size={20} /></button>
            </div>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 md:p-6">
              {stageLoading && <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-5 text-sm text-slate-600"><RefreshCw size={18} className="animate-spin" /> Carregando histórico e etapas do paciente...</div>}
              {stageError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{stageError}</div>}

              {stageDetails && (
                <>
                  <section className="rounded-xl border border-sky-200 bg-sky-50 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-sky-700">Etapa atual</p>
                    <p className="mt-1 text-lg font-bold text-slate-900">{situationLabel(stageDetails.situacao)}</p>
                    {stageDetails.motivoSaida && <p className="mt-2 text-sm text-slate-700">Motivo do encerramento: {stageDetails.motivoSaida}</p>}
                    {stageDetails.proximoContatoEm && <p className="mt-2 text-sm text-slate-700">Próximo contato previsto: {dateBR(stageDetails.proximoContatoEm)}</p>}
                  </section>

                  {(stageDetails.triagens ?? []).some((triage) => triage.encaminhamentos?.length) && (
                    <section className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold text-slate-900">Encaminhamentos do CEPSI</h3><p className="mt-1 text-xs text-slate-500">Modalidades, equipe designada e situação registrada.</p></div>{canManageTeam && lastTriage(stageDetails)?.resultado === 'PERMANECE_CEPSI' && <button type="button" onClick={() => openModalitiesEditor(stageDetails)} className={`${button} border border-sky-200 bg-white text-sky-800 hover:bg-sky-50`}>Editar modalidades</button>}</div>
                      {(stageDetails.triagens ?? []).flatMap((triage) => triage.encaminhamentos ?? []).map((referral) => (
                        <div key={referral.id} className="rounded-xl border border-slate-200 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-semibold text-slate-800">{modalityLabel(referral.modalidade)}</p>
                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{situationLabel(referral.situacao)}</span>
                          </div>
                          <div className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
                            <p className="text-slate-600">Estagiário: <strong className="font-semibold text-slate-800">{referral.estagiariosNomesSnapshot?.length ? referral.estagiariosNomesSnapshot.join(', ') : referral.estagiario?.nome || referral.estagiarioNomeSnapshot || 'A definir'}</strong></p>
                            <p className="text-slate-600">Supervisor: <strong className="font-semibold text-slate-800">{referral.supervisoresNomesSnapshot?.length ? referral.supervisoresNomesSnapshot.join(', ') : referral.supervisor?.nome || referral.supervisorNomeSnapshot || 'A definir'}</strong></p>
                          </div>
                        </div>
                      ))}
                    </section>
                  )}

                  {(stageDetails.triagens ?? []).some((triage) => triage.resultado === 'ENCAMINHAMENTO_EXTERNO') && (
                    <section className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4">
                      <h3 className="font-semibold text-slate-900">Encaminhamento externo</h3>
                      {(stageDetails.triagens ?? []).filter((triage) => triage.resultado === 'ENCAMINHAMENTO_EXTERNO').map((triage) => (
                        <div key={triage.id} className="mt-2 space-y-1 text-sm text-slate-700">
                          <p><strong>Serviço:</strong> {triage.servicoDestino || 'Não informado'}</p>
                          <p><strong>Motivo:</strong> {triage.motivoEncaminhamento || 'Não informado'}</p>
                          {canManageTeam && (
                            <button type="button" onClick={() => openRetification(triage)} className="mt-2 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-50">
                              Retificar dados do encaminhamento
                            </button>
                          )}
                        </div>
                      ))}
                    </section>
                  )}

                  <section>
                    <h3 className="mb-3 font-semibold text-slate-900">Histórico de etapas</h3>
                    {stageTimeline.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">Não há movimentações registradas para esta entrada.</p>
                    ) : (
                      <ol className="space-y-0">
                        {stageTimeline.map((event, index) => (
                          <li key={event.id} className="relative flex gap-3 pb-5 last:pb-0">
                            {index < stageTimeline.length - 1 && <span aria-hidden="true" className="absolute left-[9px] top-5 h-[calc(100%-12px)] w-px bg-slate-200" />}
                            <span className={`relative mt-1 h-[19px] w-[19px] shrink-0 rounded-full border-2 ${event.category === 'triagem' ? 'border-sky-600 bg-sky-100' : event.category === 'contato' ? 'border-amber-500 bg-amber-100' : 'border-slate-400 bg-white'}`} />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                                <p className="text-sm font-semibold text-slate-800">{event.title}</p>
                                <time className="text-xs text-slate-500">{dateTimeBR(event.date)}</time>
                              </div>
                              {event.description && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{event.description}</p>}
                              {event.author && <p className="mt-1 text-xs text-slate-500">Responsável: {event.author}</p>}
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                  </section>
                </>
              )}
            </div>

            <div className="flex justify-end border-t border-slate-100 px-5 py-4">
              <button type="button" onClick={closeStage} disabled={stageLoading} className={`${button} border border-slate-200 text-slate-700 hover:bg-slate-50`}>Fechar</button>
            </div>
          </section>
        </div>
      )}

      {editingModalitiesEntry && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/60 p-3 md:p-6">
          <form onSubmit={saveModalities} className="w-full max-w-xl space-y-4 rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-xs font-bold uppercase tracking-wide text-sky-700">Permanência no CEPSI</p><h2 className="mt-1 text-lg font-bold text-slate-900">Gerenciar modalidades</h2><p className="mt-1 text-sm text-slate-500">A decisão de permanência será mantida. As modalidades removidas ficarão canceladas no histórico.</p></div>
              <button type="button" onClick={() => setEditingModalitiesEntry(null)} disabled={modalitiesSaving} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Fechar"><X size={19} /></button>
            </div>
            <div className="space-y-2">
              {MODALITIES.map((item) => (
                <label key={item.value} className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3">
                  <input type="checkbox" className="mt-1" checked={selectedModalities.includes(item.value)} onChange={(e) => setSelectedModalities((current) => e.target.checked ? [...current, item.value] : current.filter((value) => value !== item.value))} />
                  <span><span className="block text-sm font-semibold text-slate-800">{item.label}</span><span className="block text-xs text-slate-500">{item.description}</span></span>
                </label>
              ))}
            </div>
            {modalitiesError && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{modalitiesError}</div>}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button type="button" onClick={() => setEditingModalitiesEntry(null)} disabled={modalitiesSaving} className={`${button} border border-slate-200 text-slate-600`}>Cancelar</button>
              <button type="submit" disabled={modalitiesSaving} className={`${button} bg-[#075078] text-white`}>{modalitiesSaving ? 'Salvando...' : 'Salvar modalidades'}</button>
            </div>
          </form>
        </div>
      )}

      {retificationTarget && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-3 md:p-6">
          <form onSubmit={saveRetification} className="w-full max-w-xl space-y-4 rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-indigo-700">Auditoria da triagem</p>
                <h2 className="mt-1 text-lg font-bold text-slate-900">Retificar encaminhamento externo</h2>
                <p className="mt-1 text-sm text-slate-500">A decisão original não será apagada. A versão anterior ficará registrada.</p>
              </div>
              <button type="button" onClick={() => setRetificationTarget(null)} disabled={retificationSaving} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Fechar"><X size={19} /></button>
            </div>
            <label className="block text-sm font-semibold text-slate-700">Serviço de destino<input required className={input} value={retificationDestination} onChange={(e) => setRetificationDestination(e.target.value)} /></label>
            <label className="block text-sm font-semibold text-slate-700">Motivo do encaminhamento<textarea required rows={3} className={input} value={retificationReason} onChange={(e) => setRetificationReason(e.target.value)} /></label>
            <label className="block text-sm font-semibold text-slate-700">Justificativa da retificação<textarea required rows={3} className={input} value={retificationJustification} onChange={(e) => setRetificationJustification(e.target.value)} placeholder="Explique por que os dados precisam ser corrigidos." /></label>
            {retificationError && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{retificationError}</div>}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button type="button" onClick={() => setRetificationTarget(null)} disabled={retificationSaving} className={`${button} border border-slate-200 text-slate-600`}>Cancelar</button>
              <button type="submit" disabled={retificationSaving} className={`${button} bg-indigo-700 text-white`}>{retificationSaving ? 'Salvando...' : 'Confirmar retificação'}</button>
            </div>
          </form>
        </div>
      )}

      {editingReferral && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-3 md:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) closeAssignment(); }}>
          <form onSubmit={saveAssignment} className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-2xl md:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-sky-700">Equipe do CEPSI</p>
                <h2 className="mt-1 text-lg font-bold text-slate-900">Designar equipe</h2>
                <p className="mt-1 text-sm text-slate-500">{displayName(editingReferral.entry.paciente)} · {modalityLabel(editingReferral.referral.modalidade)}</p>
              </div>
              <button type="button" onClick={closeAssignment} disabled={assignmentSaving} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Fechar"><X size={19} /></button>
            </div>
            <label className="block text-sm font-semibold text-slate-700">Estagiário<select className={input} value={assignedInternId} onChange={(e) => setAssignedInternId(e.target.value)}><option value="">A definir / aguardando vaga</option>{interns.map((person) => <option key={person.id} value={person.id}>{person.nome}</option>)}</select></label>
            <label className="block text-sm font-semibold text-slate-700">Supervisor<select className={input} value={assignedSupervisorId} onChange={(e) => setAssignedSupervisorId(e.target.value)}><option value="">A definir / aguardando vaga</option>{supervisors.map((person) => <option key={person.id} value={person.id}>{person.nome}</option>)}</select></label>
            {assignedInternId && assignedSupervisorId && <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
              <p className="font-semibold text-slate-800">Disponibilidade simultânea da equipe</p>
              {teamCompatibilityLoading ? <p className="mt-1 text-xs text-slate-500">Consultando jornadas...</p> : teamCompatibilityError ? <p className="mt-1 text-xs text-rose-700">{teamCompatibilityError}</p> : teamCompatibility?.possuiHorarioComum ? <div className="mt-2 space-y-1">{teamCompatibility.horariosComuns.map((day: any) => <p key={day.diaSemana} className="text-xs text-emerald-800"><strong>{day.dia}:</strong> {day.horarios.map((slot: any) => `${slot.inicio}–${slot.fim}`).join(', ')}</p>)}</div> : <p className="mt-1 text-xs text-rose-700">Não há horário de trabalho em comum. Ajuste as jornadas ou selecione outros profissionais.</p>}
            </div>}
            <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">Para deixar a modalidade aguardando equipe, mantenha os dois campos vazios. O estagiário e o supervisor precisam ter ao menos uma faixa semanal de trabalho em comum.</p>
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button type="button" onClick={closeAssignment} disabled={assignmentSaving} className={`${button} border border-slate-200 text-slate-600 hover:bg-slate-50`}>Cancelar</button>
              <button type="submit" disabled={assignmentSaving || teamCompatibilityLoading || Boolean(assignedInternId) !== Boolean(assignedSupervisorId) || Boolean(assignedInternId && assignedSupervisorId && !teamCompatibility?.possuiHorarioComum)} className={`${button} bg-[#075078] text-white hover:bg-[#063d5d]`}>{assignmentSaving ? 'Salvando...' : 'Salvar equipe'}</button>
            </div>
          </form>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 md:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
          <form onSubmit={saveTriage} className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 md:px-6">
              <div><p className="text-xs font-bold uppercase tracking-wide text-sky-700">Registro formal</p><h2 className="mt-1 text-xl font-bold text-slate-900">Triagem de {displayName(selected.paciente)}</h2><p className="mt-1 text-xs text-slate-500">Entrada na fila em {dateBR(selected.dataEntrada)} · {daysWaiting(selected.dataEntrada)} dia(s) de espera</p></div>
              <button type="button" disabled={saving} onClick={closeModal} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Fechar"><X size={20} /></button>
            </div>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 md:p-6">
              <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-800"><UserRound size={16} /> Dados para identificação</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div><p className="text-xs text-slate-500">Nome completo</p><p className="text-sm font-medium text-slate-800">{selected.paciente?.nomeCompleto || '—'}</p></div>
                  <div><p className="text-xs text-slate-500">CPF</p><p className="text-sm font-medium text-slate-800">{selected.paciente?.cpf || '—'}</p></div>
                  <div><p className="text-xs text-slate-500">Telefone celular</p><p className="text-sm font-medium text-slate-800">{selected.paciente?.telefoneCelular || selected.paciente?.telefone || '—'}</p></div>
                  <div><p className="text-xs text-slate-500">Data de nascimento</p><p className="text-sm font-medium text-slate-800">{dateBR(selected.paciente?.dataNascimento)}</p></div>
                  <div><p className="text-xs text-slate-500">Tipo de atendimento solicitado</p><p className="text-sm font-medium text-slate-800">{selected.paciente?.tipoAtendimento || '—'}</p></div>
                  <div className="sm:col-span-2"><p className="text-xs text-slate-500">Demanda</p><p className="whitespace-pre-wrap text-sm text-slate-800">{selected.paciente?.demanda || '—'}</p></div>
                  <div className="sm:col-span-2"><p className="text-xs text-slate-500">Descrição da queixa</p><p className="whitespace-pre-wrap text-sm text-slate-800">{selected.paciente?.descricaoQueixa || '—'}</p></div>
                  <div><p className="text-xs text-slate-500">Responsável legal</p><p className="text-sm text-slate-800">{selected.paciente?.nomeResponsavel || '—'}</p></div>
                  <div><p className="text-xs text-slate-500">Telefone do responsável</p><p className="text-sm text-slate-800">{selected.paciente?.telefoneResponsavel || '—'}</p></div>
                  <div className="sm:col-span-2"><p className="text-xs text-slate-500">Necessidades específicas / acessibilidade</p><p className="whitespace-pre-wrap text-sm text-slate-800">{selected.paciente?.necessidadesEspecificas || '—'}</p></div>
                  <div><p className="text-xs text-slate-500">Rede de apoio</p><p className="text-sm text-slate-800">{selected.paciente?.contatoRedeApoio || '—'}</p></div>
                  <div><p className="text-xs text-slate-500">Disponibilidade de horário</p><p className="text-sm text-slate-800">{selected.paciente?.disponibilidadeHorario || '—'}</p></div>
                </div>
              </section>

              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-semibold text-slate-700">Data da triagem<input required type="date" max={localToday()} className={input} value={dataTriagem} onChange={(e) => setDataTriagem(e.target.value)} /></label>
                <label className="block text-sm font-semibold text-slate-700">Responsável pela triagem<select required className={input} value={responsavelId} onChange={(e) => setResponsavelId(e.target.value)}><option value="">Selecione coordenador/supervisor</option>{responsableOptions.map((person) => <option key={person.id} value={person.id}>{person.nome} — {responsibleFunctionsLabel(person)}</option>)}</select>{responsableOptions.length === 0 && <span className="mt-1 block text-xs font-normal text-amber-700">Nenhum supervisor/coordenador ativo foi encontrado para seleção.</span>}</label>
              </section>

              <section className="space-y-3">
                <div><h3 className="text-sm font-bold text-slate-900">Decisão da triagem</h3><p className="mt-1 text-xs text-slate-500">Escolha o destino após a avaliação. Esta decisão será registrada no histórico.</p></div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className={`cursor-pointer rounded-xl border p-4 transition ${resultado === 'PERMANECE_CEPSI' ? 'border-sky-500 bg-sky-50' : 'border-slate-200 hover:bg-slate-50'}`}><input type="radio" name="resultado" value="PERMANECE_CEPSI" checked={resultado === 'PERMANECE_CEPSI'} onChange={() => setResultado('PERMANECE_CEPSI')} className="mr-2" /><span className="font-semibold text-slate-800">Permanecer no CEPSI</span><p className="mt-1 pl-6 text-xs text-slate-500">Definir uma ou mais modalidades internas.</p></label>
                  <label className={`cursor-pointer rounded-xl border p-4 transition ${resultado === 'ENCAMINHAMENTO_EXTERNO' ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50'}`}><input type="radio" name="resultado" value="ENCAMINHAMENTO_EXTERNO" checked={resultado === 'ENCAMINHAMENTO_EXTERNO'} onChange={() => setResultado('ENCAMINHAMENTO_EXTERNO')} className="mr-2" /><span className="font-semibold text-slate-800">Encaminhar para outro serviço</span><p className="mt-1 pl-6 text-xs text-slate-500">Registra o destino e encerra esta entrada na fila.</p></label>
                </div>
              </section>

              {resultado === 'PERMANECE_CEPSI' ? (
                <section className="space-y-3">
                  <div><h3 className="text-sm font-bold text-slate-900">Modalidade(s) indicada(s)</h3><p className="mt-1 text-xs text-slate-500">Marque todas as modalidades necessárias. A equipe pode ser designada agora ou posteriormente.</p></div>
                  {MODALITIES.map((item) => {
                    const checked = modalidades.includes(item.value);
                    const allocation = alocacoes[item.value];
                    return <div key={item.value} className={`rounded-xl border p-4 ${checked ? 'border-sky-200 bg-sky-50/60' : 'border-slate-200'}`}>
                      <label className="flex cursor-pointer items-start gap-3"><input type="checkbox" checked={checked} onChange={() => toggleModality(item.value)} className="mt-1 h-4 w-4 rounded border-slate-300 text-sky-700" /><span><span className="block text-sm font-semibold text-slate-800">{item.label}</span><span className="mt-0.5 block text-xs text-slate-500">{item.description}</span></span></label>
                      {checked && <div className="mt-4 grid grid-cols-1 gap-4 border-t border-sky-100 pt-3 sm:grid-cols-2">
                        <SearchableMultiSelect
                          label="Estagiários"
                          placeholder="Pesquisar estagiário pelo nome..."
                          people={interns}
                          selectedIds={allocation.estagiariosIds}
                          onToggle={(id) => toggleAllocation(item.value, 'estagiariosIds', id)}
                          emptyMessage="Nenhum estagiário ativo disponível."
                        />
                        <SearchableMultiSelect
                          label="Supervisores"
                          placeholder="Pesquisar supervisor pelo nome..."
                          people={supervisors}
                          selectedIds={allocation.supervisoresIds}
                          onToggle={(id) => toggleAllocation(item.value, 'supervisoresIds', id)}
                          emptyMessage="Nenhum supervisor ativo disponível."
                        />
                        <p className="text-xs text-slate-500 sm:col-span-2">A modalidade fica aguardando vaga se nenhum integrante for designado. Para iniciar a etapa, selecione ao menos um estagiário e um supervisor.</p>
                      </div>}
                    </div>;
                  })}
                </section>
              ) : (
                <section className="grid grid-cols-1 gap-4 rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
                  <label className="block text-sm font-semibold text-slate-700">Serviço de destino<input required className={input} value={servicoDestino} onChange={(e) => setServicoDestino(e.target.value)} placeholder="Nome do serviço, unidade ou instituição" /></label>
                  <label className="block text-sm font-semibold text-slate-700">Motivo do encaminhamento<textarea required rows={3} className={input} value={motivoEncaminhamento} onChange={(e) => setMotivoEncaminhamento(e.target.value)} placeholder="Registre a justificativa e orientações do encaminhamento" /></label>
                </section>
              )}

              <label className="block text-sm font-semibold text-slate-700">Observações da triagem<textarea rows={3} className={input} value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Informações complementares relevantes para o registro" /></label>

              {modalError && <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={17} className="mt-0.5 shrink-0" />{modalError}</div>}
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 px-5 py-4 sm:flex-row sm:justify-end md:px-6">
              <button type="button" onClick={closeModal} disabled={saving} className={`${button} border border-slate-200 text-slate-600 hover:bg-slate-50`}>Cancelar</button>
              <button type="submit" disabled={saving} className={`${button} bg-[#075078] text-white hover:bg-[#063d5d]`}><CheckCircle2 size={16} />{saving ? 'Salvando...' : 'Registrar triagem'}</button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
