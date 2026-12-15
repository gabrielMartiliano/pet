'use client';

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays, Plus, RefreshCw, Search, CheckCircle2, X, AlertCircle, Settings2,
} from 'lucide-react';
import Link from 'next/link';

type Referral = {
  id: string;
  modalidade: string;
  situacao: string;
  estagiariosIds?: number[];
  estagiariosNomesSnapshot?: string[];
  supervisoresIds?: number[];
  supervisoresNomesSnapshot?: string[];
  estagiarioId?: number | null;
  estagiarioNomeSnapshot?: string | null;
  supervisorId?: number | null;
  supervisorNomeSnapshot?: string | null;
};
type QueueEntry = {
  id: string;
  pacienteId?: string;
  paciente: { id: string; nomeCompleto: string; nomeSocial?: string | null; telefoneCelular?: string | null };
  triagens?: { resultado: string; encaminhamentos?: Referral[] }[];
};
type Appointment = {
  id: string;
  pacienteId: string;
  encaminhamentoId: string;
  dataInicio: string;
  dataFim: string;
  status: 'AGENDADO' | 'CONFIRMADO' | 'REALIZADO' | 'FALTA' | 'CANCELADO';
  observacao?: string | null;
  motivoCancelamento?: string | null;
  estagiariosIds: number[];
  estagiariosNomesSnapshot: string[];
  supervisoresIds: number[];
  supervisoresNomesSnapshot: string[];
  paciente: { id: string; nomeCompleto: string; nomeSocial?: string | null; telefoneCelular?: string | null };
  encaminhamento: { id: string; modalidade: string; situacao: string };
  historico?: { id: string; acao: string; autorNome: string; createdAt: string; justificativa?: string | null }[];
};
type ModalMode = 'create' | 'reschedule' | null;

const API_URL = process.env.NEXT_PUBLIC_BACKEND_URL;
const STATUS_LABEL: Record<Appointment['status'], string> = {
  AGENDADO: 'Agendado', CONFIRMADO: 'Confirmado', REALIZADO: 'Realizado',
  FALTA: 'Falta', CANCELADO: 'Cancelado',
};
const WEEKDAY_LABEL = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const MODALITY_LABEL: Record<string, string> = {
  AVALIACAO_PSICOLOGICA: 'Avaliação psicológica',
  PSICOTERAPIA_INDIVIDUAL: 'Psicoterapia individual / Psicanálise',
  PSICOTERAPIA_GRUPO: 'Psicoterapia em grupo',
};

function localDate(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
}
function dateTimeLabel(value: string) {
  return new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}
function toLocalInput(value: string) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16);
}
function unwrap<T>(body: any): T[] {
  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.data)) return body.data;
  return [];
}
function patientName(patient?: Appointment['paciente'] | QueueEntry['paciente']) {
  return patient?.nomeSocial?.trim() || patient?.nomeCompleto || 'Paciente sem nome';
}
function teamFromReferral(referral: Referral) {
  return {
    interns: referral.estagiariosIds?.length ? referral.estagiariosIds : referral.estagiarioId ? [referral.estagiarioId] : [],
    supervisors: referral.supervisoresIds?.length ? referral.supervisoresIds : referral.supervisorId ? [referral.supervisorId] : [],
    internNames: referral.estagiariosNomesSnapshot?.length ? referral.estagiariosNomesSnapshot : referral.estagiarioNomeSnapshot ? [referral.estagiarioNomeSnapshot] : [],
    supervisorNames: referral.supervisoresNomesSnapshot?.length ? referral.supervisoresNomesSnapshot : referral.supervisorNomeSnapshot ? [referral.supervisorNomeSnapshot] : [],
  };
}

export default function ReservasPage() {
  const today = localDate(new Date());
  const firstDay = `${today.slice(0, 7)}-01`;
  const lastDayDate = new Date(new Date(`${firstDay}T12:00:00`).getFullYear(), new Date(`${firstDay}T12:00:00`).getMonth() + 1, 0);
  const [from, setFrom] = useState(firstDay);
  const [to, setTo] = useState(localDate(lastDayDate));
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [entries, setEntries] = useState<QueueEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [success, setSuccess] = useState('');
  const [mode, setMode] = useState<ModalMode>(null);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [selectedReferralId, setSelectedReferralId] = useState('');
  const [startValue, setStartValue] = useState('');
  const [endValue, setEndValue] = useState('');
  const [observation, setObservation] = useState('');
  const [justification, setJustification] = useState('');
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [pendingStatus, setPendingStatus] = useState<{ item: Appointment; status: Appointment['status'] } | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [availability, setAvailability] = useState<{ profissionalId: number; nome: string; disponivel: boolean; motivo: string | null }[]>([]);
  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const [weeklyHours, setWeeklyHours] = useState<{ id: string; profissionalId: number; diaSemana: number; horaInicio: string; horaFim: string; profissional: { nome: string } }[]>([]);
  const [loadingWeeklyHours, setLoadingWeeklyHours] = useState(false);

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
      try { body = JSON.parse(raw); }
      catch { throw new Error('O servidor retornou uma resposta inválida.'); }
    }
    if (!response.ok) {
      const message = Array.isArray(body?.message) ? body.message.join(', ') : body?.message;
      throw new Error(message || `Erro ${response.status}`);
    }
    return body;
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ de: from, ate: to });
      if (statusFilter) params.set('status', statusFilter);
      const [agendaResponse, queueResponse] = await Promise.all([
        request(`/agendamentos?${params.toString()}`),
        request('/fila-espera?limit=100'),
      ]);
      setAppointments(unwrap<Appointment>(agendaResponse));
      setEntries(unwrap<QueueEntry>(queueResponse));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível carregar a agenda.');
    } finally {
      setLoading(false);
    }
  }, [request, from, to, statusFilter]);

  useEffect(() => { void load(); }, [load]);

  const referralOptions = useMemo(() => {
    return entries.flatMap((entry) => (entry.triagens ?? [])
      .filter((triage) => triage.resultado === 'PERMANECE_CEPSI')
      .flatMap((triage) => (triage.encaminhamentos ?? [])
        .filter((referral) => !['CANCELADO', 'FINALIZADO'].includes(referral.situacao) && teamFromReferral(referral).interns.length > 0 && teamFromReferral(referral).supervisors.length > 0)
        .map((referral) => ({ entry, referral, team: teamFromReferral(referral) }))));
  }, [entries]);

  useEffect(() => {
    if (mode !== 'create' || !selectedReferralId) {
      setWeeklyHours([]);
      return;
    }
    const option = referralOptions.find((item) => item.referral.id === selectedReferralId);
    if (!option) { setWeeklyHours([]); return; }
    let active = true;
    setLoadingWeeklyHours(true);
    const ids = [...option.team.interns, ...option.team.supervisors];
    request(`/agendamentos/horarios-trabalho?profissionalIds=${ids.join(',')}`)
      .then((data) => { if (active) setWeeklyHours(Array.isArray(data) ? data : []); })
      .catch(() => { if (active) setWeeklyHours([]); })
      .finally(() => { if (active) setLoadingWeeklyHours(false); });
    return () => { active = false; };
  }, [mode, selectedReferralId, referralOptions, request]);

  useEffect(() => {
    if (mode !== 'create' || !selectedReferralId || !startValue || !endValue || new Date(endValue) <= new Date(startValue)) {
      setAvailability([]); return;
    }
    const option = referralOptions.find((item) => item.referral.id === selectedReferralId);
    if (!option) { setAvailability([]); return; }
    let active = true;
    setCheckingAvailability(true);
    const params = new URLSearchParams({
      dataInicio: new Date(startValue).toISOString(), dataFim: new Date(endValue).toISOString(),
      profissionalIds: [...option.team.interns, ...option.team.supervisors].join(','),
    });
    request(`/agendamentos/disponibilidade?${params.toString()}`)
      .then((data) => { if (active) setAvailability(Array.isArray(data) ? data : []); })
      .catch(() => { if (active) setAvailability([]); })
      .finally(() => { if (active) setCheckingAvailability(false); });
    return () => { active = false; };
  }, [mode, selectedReferralId, startValue, endValue, referralOptions, request]);

  const filteredAppointments = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR');
    return appointments.filter((item) => {
      const name = patientName(item.paciente).toLocaleLowerCase('pt-BR');
      const modality = MODALITY_LABEL[item.encaminhamento.modalidade] ?? item.encaminhamento.modalidade;
      return !term || name.includes(term) || modality.toLocaleLowerCase('pt-BR').includes(term);
    });
  }, [appointments, search]);

  function openCreate() {
    setEditing(null);
    setMode('create');
    setError('');
    setModalError('');
    setSelectedReferralId('');
    setObservation('');
    setJustification('');
    const start = new Date();
    start.setMinutes(Math.ceil(start.getMinutes() / 15) * 15, 0, 0);
    const end = new Date(start.getTime() + 50 * 60000);
    setStartValue(toLocalInput(start.toISOString()));
    setEndValue(toLocalInput(end.toISOString()));
  }

  function openReschedule(item: Appointment) {
    setEditing(item);
    setMode('reschedule');
    setError('');
    setModalError('');
    setStartValue(toLocalInput(item.dataInicio));
    setEndValue(toLocalInput(item.dataFim));
    setObservation(item.observacao ?? '');
    setJustification('');
  }

  async function submitAppointment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!startValue || !endValue || new Date(endValue) <= new Date(startValue)) {
      setModalError('O horário final deve ser posterior ao horário inicial. Confira as datas e os horários informados.');
      return;
    }
    setSaving(true);
    setModalError('');
    setError('');
    try {
      const body = {
        dataInicio: new Date(startValue).toISOString(),
        dataFim: new Date(endValue).toISOString(),
        observacao: observation.trim() || undefined,
      };
      if (mode === 'create') {
        const option = referralOptions.find((item) => item.referral.id === selectedReferralId);
        if (!option) throw new Error('Selecione um encaminhamento válido.');
        await request('/agendamentos', {
          method: 'POST',
          body: JSON.stringify({
            ...body,
            pacienteId: option.entry.paciente.id,
            encaminhamentoId: option.referral.id,
            estagiariosIds: option.team.interns,
            supervisoresIds: option.team.supervisors,
          }),
        });
        setSuccess('Agendamento criado com sucesso.');
      } else if (editing) {
        await request(`/agendamentos/${editing.id}/remarcar`, {
          method: 'PATCH',
          body: JSON.stringify({ ...body, justificativa: justification.trim() || undefined }),
        });
        setSuccess('Agendamento remarcado com sucesso.');
      }
      setMode(null);
      await load();
    } catch (e) {
      setModalError(e instanceof Error ? e.message : 'Não foi possível salvar o agendamento.');
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(item: Appointment, status: Appointment['status'], reason?: string) {
    setSaving(true);
    setError('');
    try {
      await request(`/agendamentos/${item.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, justificativa: reason }),
      });
      setSuccess(`Status atualizado: ${STATUS_LABEL[status]}.`);
      setCancelTarget(null);
      setCancelReason('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível atualizar o status.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-full w-full bg-slate-50 p-3 md:p-6">
      <div className="mx-auto w-full max-w-[1500px] space-y-5">
        <header className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-sky-700">Gestão de atendimento</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Agendamentos</h1>
            <p className="mt-1 text-sm text-slate-500">Organize os atendimentos e acompanhe a agenda da equipe do CEPSI.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/Agendamentos/disponibilidade" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Settings2 size={16}/> Disponibilidade da equipe</Link>
            <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''}/> Atualizar
            </button>
            <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-lg bg-[#176d89] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#125a73]">
              <Plus size={16}/> Novo agendamento
            </button>
          </div>
        </header>

        {error && !mode && <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={17} className="mt-0.5 shrink-0"/>{error}<button className="ml-auto" onClick={() => setError('')}><X size={15}/></button></div>}
        {success && <div role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 size={17}/>{success}<button className="ml-auto" onClick={() => setSuccess('')}><X size={15}/></button></div>}

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: 'Agendados', value: appointments.filter((a) => a.status === 'AGENDADO').length, color: 'text-sky-700' },
            { label: 'Confirmados', value: appointments.filter((a) => a.status === 'CONFIRMADO').length, color: 'text-indigo-700' },
            { label: 'Realizados', value: appointments.filter((a) => a.status === 'REALIZADO').length, color: 'text-emerald-700' },
            { label: 'Faltas', value: appointments.filter((a) => a.status === 'FALTA').length, color: 'text-amber-700' },
          ].map((item) => <div key={item.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-sm text-slate-500">{item.label}</p><p className={`mt-2 text-2xl font-bold ${item.color}`}>{item.value}</p></div>)}
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 xl:flex-row xl:items-end xl:justify-between">
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs font-semibold text-slate-600">De<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1 block rounded-lg border border-slate-200 px-3 py-2 text-sm"/></label>
              <label className="text-xs font-semibold text-slate-600">Até<input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1 block rounded-lg border border-slate-200 px-3 py-2 text-sm"/></label>
              <label className="text-xs font-semibold text-slate-600">Status<select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="mt-1 block rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"><option value="">Todos</option>{Object.entries(STATUS_LABEL).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
            </div>
            <div className="relative w-full xl:max-w-sm"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar paciente ou modalidade" className="w-full rounded-lg border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-sky-600"/></div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[950px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Paciente</th><th className="px-4 py-3">Modalidade</th><th className="px-4 py-3">Data e horário</th><th className="px-4 py-3">Equipe</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Ações</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-500">Carregando agendamentos...</td></tr>
                : filteredAppointments.length === 0 ? <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-500"><CalendarDays size={28} className="mx-auto mb-2 text-slate-300"/>Nenhum agendamento encontrado no período.</td></tr>
                : filteredAppointments.map((item) => (
                  <Fragment key={item.id}>
                  <tr className="hover:bg-slate-50">
                    <td className="px-4 py-3"><p className="font-semibold text-slate-800">{patientName(item.paciente)}</p><p className="text-xs text-slate-500">{item.paciente.telefoneCelular || 'Sem telefone'}</p></td>
                    <td className="px-4 py-3 text-slate-600">{MODALITY_LABEL[item.encaminhamento.modalidade] ?? item.encaminhamento.modalidade}</td>
                    <td className="px-4 py-3"><p className="font-medium text-slate-800">{dateTimeLabel(item.dataInicio)}</p><p className="text-xs text-slate-500">até {new Date(item.dataFim).toLocaleTimeString('pt-BR', {hour:'2-digit',minute:'2-digit'})}</p></td>
                    <td className="px-4 py-3 text-xs text-slate-600"><p><strong>Estagiários:</strong> {item.estagiariosNomesSnapshot.join(', ')}</p><p className="mt-1"><strong>Supervisores:</strong> {item.supervisoresNomesSnapshot.join(', ')}</p></td>
                    <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.status === 'CANCELADO' || item.status === 'FALTA' ? 'bg-amber-50 text-amber-800' : item.status === 'REALIZADO' ? 'bg-emerald-50 text-emerald-800' : 'bg-sky-50 text-sky-800'}`}>{STATUS_LABEL[item.status]}</span></td>
                    <td className="px-4 py-3 text-right"><div className="flex flex-wrap justify-end gap-1">
                      {['AGENDADO','CONFIRMADO'].includes(item.status) && <>
                        <button onClick={() => openReschedule(item)} className="min-h-10 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm font-bold text-sky-800 hover:bg-sky-100">Editar horário</button>
                        {item.status === 'AGENDADO' && <button onClick={() => setPendingStatus({ item, status: 'CONFIRMADO' })} className="min-h-10 rounded-lg bg-sky-800 px-3 py-2 text-sm font-bold text-white hover:bg-sky-900">Confirmar</button>}
                        <button onClick={() => { setCancelTarget(item); setCancelReason(''); }} className="min-h-10 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-700 hover:bg-red-50">Cancelar</button>
                        <button onClick={() => setPendingStatus({ item, status: 'REALIZADO' })} className="min-h-10 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800 hover:bg-emerald-100">Realizado</button>
                        <button onClick={() => setPendingStatus({ item, status: 'FALTA' })} className="min-h-10 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-bold text-amber-800 hover:bg-amber-100">Registrar falta</button>
                      </>}
                      <button onClick={() => setExpandedHistoryId((current) => current === item.id ? null : item.id)} className="rounded-md border px-2 py-1 text-xs font-semibold hover:bg-slate-50">{expandedHistoryId === item.id ? 'Fechar histórico' : 'Histórico'}</button>
                    </div></td>
                  </tr>
                  {expandedHistoryId === item.id && <tr><td colSpan={6} className="bg-slate-50 px-5 py-4">
                    <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Histórico de alterações</p>
                    {item.historico?.length ? <ol className="space-y-2">{item.historico.map((event) => <li key={event.id} className="border-l-2 border-sky-300 pl-3 text-xs text-slate-600"><p className="font-semibold text-slate-800">{event.acao.replace(/_/g, ' ')}</p><p>{new Date(event.createdAt).toLocaleString('pt-BR')} · {event.autorNome}</p>{event.justificativa && <p className="mt-1">Justificativa: {event.justificativa}</p>}</li>)}</ol> : <p className="text-xs text-slate-500">Nenhuma movimentação registrada.</p>}
                  </td></tr>}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {mode && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-3 md:p-6">
          <form onSubmit={submitAppointment} className="max-h-[94vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-wide text-sky-700">Agenda CEPSI</p><h2 className="mt-1 text-xl font-bold">{mode === 'create' ? 'Novo agendamento' : 'Remarcar atendimento'}</h2></div><button type="button" onClick={() => setMode(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18}/></button></div>
            {modalError && <div role="alert" aria-live="assertive" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"><AlertCircle size={17} className="mt-0.5 shrink-0"/><span className="flex-1">{modalError}</span><button type="button" aria-label="Fechar mensagem" onClick={() => setModalError('')} className="rounded p-1 hover:bg-red-100"><X size={15}/></button></div>}
            {mode === 'create' && <label className="block text-sm font-semibold text-slate-700">Paciente e modalidade<select required value={selectedReferralId} onChange={(e) => setSelectedReferralId(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="">Selecione o encaminhamento...</option>{referralOptions.map(({entry,referral}) => <option key={referral.id} value={referral.id}>{patientName(entry.paciente)} — {MODALITY_LABEL[referral.modalidade] ?? referral.modalidade}</option>)}</select></label>}
            {mode === 'create' && selectedReferralId && (() => {
              const option = referralOptions.find((item) => item.referral.id === selectedReferralId);
              if (!option) return null;
              return <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600"><p><strong>Estagiários:</strong> {option.team.internNames.join(', ') || option.team.interns.join(', ')}</p><p className="mt-1"><strong>Supervisores:</strong> {option.team.supervisorNames.join(', ') || option.team.supervisors.join(', ')}</p></div>;
            })()}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold text-slate-700">Início<input required type="datetime-local" value={startValue} onChange={(e) => setStartValue(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5"/></label>
              <label className="text-sm font-semibold text-slate-700">Término<input required type="datetime-local" value={endValue} onChange={(e) => setEndValue(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5"/></label>
            </div>
            {mode === 'create' && selectedReferralId && <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 space-y-3">
              <div><p className="text-sm font-bold text-slate-800">Horários habituais da equipe</p><p className="mt-0.5 text-xs text-slate-600">Confira aqui os dias e períodos cadastrados, sem precisar abrir a tela de disponibilidade.</p></div>
              {loadingWeeklyHours ? <p className="text-xs text-slate-500">Carregando horários semanais...</p> : weeklyHours.length ? <div className="space-y-2">{[...new Set(weeklyHours.map((item) => item.profissionalId))].map((id) => {
                const personHours = weeklyHours.filter((item) => item.profissionalId === id);
                const name = personHours[0]?.profissional?.nome || `Profissional ${id}`;
                return <div key={id} className="rounded-lg bg-white/80 p-2"><p className="text-xs font-semibold text-slate-800">{name}</p><div className="mt-1 flex flex-wrap gap-1.5">{personHours.map((item) => <span key={item.id} className="rounded-md bg-slate-100 px-2 py-1 text-[11px] text-slate-700">{WEEKDAY_LABEL[item.diaSemana]}: {item.horaInicio}–{item.horaFim}</span>)}</div></div>;
              })}</div> : <p className="text-xs font-medium text-amber-800">Não há horários de trabalho cadastrados para um ou mais integrantes desta equipe. Cadastre-os na tela Disponibilidade da equipe.</p>}
              <div className="border-t border-sky-200 pt-2"><p className="mb-1 text-xs font-semibold text-slate-700">Validação do período selecionado</p>{checkingAvailability ? <p className="text-xs text-slate-500">Verificando conflitos...</p> : availability.length ? <ul className="space-y-1">{availability.map((person) => <li key={person.profissionalId} className={`text-xs ${person.disponivel ? 'text-emerald-700' : 'text-red-700'}`}><strong>{person.disponivel ? 'Disponível' : 'Indisponível'}:</strong> {person.nome}{person.motivo ? ` — ${person.motivo}` : ''}</li>)}</ul> : <p className="text-xs text-slate-500">Informe um período válido para verificar conflitos.</p>}</div>
            </div>}
            <label className="block text-sm font-semibold text-slate-700">Observações<textarea rows={3} value={observation} onChange={(e) => setObservation(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm"/></label>
            {mode === 'reschedule' && <label className="block text-sm font-semibold text-slate-700">Justificativa da remarcação<textarea rows={2} value={justification} onChange={(e) => setJustification(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm" placeholder="Opcional"/></label>}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3"><button type="button" onClick={() => setMode(null)} className="rounded-lg border px-4 py-2 text-sm font-semibold">Cancelar</button><button type="submit" disabled={saving} className="rounded-lg bg-[#176d89] px-4 py-2 text-sm font-semibold text-white">{saving ? 'Salvando...' : 'Salvar'}</button></div>
          </form>
        </div>
      )}

      {pendingStatus && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center bg-slate-950/60 p-3">
          <div role="dialog" aria-modal="true" className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-2xl">
            <h2 className="text-lg font-bold">Confirmar ação</h2>
            <p className="text-sm text-slate-600">Deseja realmente alterar o status de <strong>{patientName(pendingStatus.item.paciente)}</strong> para <strong>{STATUS_LABEL[pendingStatus.status]}</strong>?</p>
            <p className="text-xs text-amber-700">Essa ação será registrada no histórico do agendamento.</p>
            <div className="flex justify-end gap-2"><button onClick={() => setPendingStatus(null)} className="min-h-11 rounded-lg border px-4 py-2 text-sm font-semibold">Voltar</button><button disabled={saving} onClick={() => { const pending = pendingStatus; setPendingStatus(null); void updateStatus(pending.item, pending.status); }} className="min-h-11 rounded-lg bg-sky-800 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Confirmar ação</button></div>
          </div>
        </div>
      )}

      {cancelTarget && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-3">
          <form onSubmit={(e) => { e.preventDefault(); void updateStatus(cancelTarget, 'CANCELADO', cancelReason); }} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-2xl">
            <h2 className="text-lg font-bold">Cancelar agendamento</h2>
            <p className="text-sm text-slate-600">{patientName(cancelTarget.paciente)} — {dateTimeLabel(cancelTarget.dataInicio)}</p>
            <label className="block text-sm font-semibold">Justificativa<textarea required minLength={3} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 p-3 text-sm" rows={3}/></label>
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setCancelTarget(null)} className="rounded-lg border px-4 py-2 text-sm">Voltar</button><button type="submit" disabled={saving || !cancelReason.trim()} className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white">Confirmar cancelamento</button></div>
          </form>
        </div>
      )}
    </main>
  );
}
