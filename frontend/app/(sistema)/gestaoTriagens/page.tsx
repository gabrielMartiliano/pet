'use client';

import Link from 'next/link';
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle, ArrowLeft, Check, CheckCircle2, ChevronLeft,
  ChevronRight, ClipboardCheck, ExternalLink, History, RefreshCw, Search,
  Users, X,
} from 'lucide-react';

type Patient = {
  id: string;
  nomeCompleto: string;
  nomeSocial?: string | null;
  cpf?: string | null;
  telefone?: string | null;
  telefoneCelular?: string | null;
};

type Triage = {
  id: string;
  filaEsperaId: string;
  dataTriagem: string;
  responsavel: string;
  resultado: string;
  destino?: string | null;
  modalidade?: string | null;
  estagiario?: string | null;
  supervisor?: string | null;
  observacao?: string | null;
  createdAt: string;
};

type QueueEntry = {
  id: string;
  dataEntrada: string;
  situacao: string;
  passouTriagem: boolean;
  paciente: Patient;
  triagemEm?: string | null;
  triagemResponsavel?: string | null;
  triagemObservacao?: string | null;
  triagens?: Triage[];
};

type Pagination = { page: number; limit: number; total: number; totalPages: number };
type Stats = { pending: number; completed: number; externalReferral: number; waitingList: number; permanentCEPSI: number };
type Tab = 'PENDENTE' | 'REALIZADA';

type TriageForm = {
  dataTriagem: string;
  responsavel: string;
  resultado: string;
  destino: string;
  modalidade: string;
  estagiario: string;
  supervisor: string;
  observacao: string;
};

const API_URL = process.env.NEXT_PUBLIC_BACKEND_URL;
const RESULTADOS = [
  { value: 'ENCAMINHAMENTO_EXTERNO', label: 'Encaminhamento para outro serviço' },
  { value: 'LISTA_ESPERA', label: 'Permanecer na lista de espera' },
  { value: 'PERMANENCIA_CEPSI', label: 'Permanência no CEPSI' },
] as const;
const MODALIDADES = [
  { value: 'AVALIACAO_PSICOLOGICA', label: 'Avaliação psicológica' },
  { value: 'PSICOTERAPIA_INDIVIDUAL_PSICANALISE', label: 'Psicoterapia individual / Psicanálise' },
  { value: 'PSICOTERAPIA_GRUPO', label: 'Psicoterapia em grupo' },
] as const;
const TERMINAIS = ['DESISTIU', 'FINALIZADO', 'CANCELADO', 'ENCAMINHADO_OUTRO_SERVICO'];

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function parseLocalDate(value?: string | null): Date {
  if (!value) return new Date(Number.NaN);
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : new Date(value);
}
function dateBR(value?: string | null): string {
  const date = parseLocalDate(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('pt-BR');
}
function toApiDate(value: string): string | undefined {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return undefined;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12).toISOString();
}
function daysWaiting(value: string): number {
  const start = parseLocalDate(value);
  if (Number.isNaN(start.getTime())) return 0;
  const todayDate = new Date();
  const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
  const todayDay = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate()).getTime();
  return Math.max(0, Math.floor((todayDay - startDay) / 86400000));
}
function resultLabel(value?: string | null): string {
  return RESULTADOS.find((item) => item.value === value)?.label ?? value ?? 'Resultado não informado';
}
function modalityLabel(value?: string | null): string {
  return MODALIDADES.find((item) => item.value === value)?.label ?? value ?? '—';
}
function unwrapList(response: any): QueueEntry[] {
  return Array.isArray(response) ? response : Array.isArray(response?.data) ? response.data : [];
}

export default function GestaoTriagensPage() {
  const [tab, setTab] = useState<Tab>('PENDENTE');
  const [entries, setEntries] = useState<QueueEntry[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 100, total: 0, totalPages: 1 });
  const [stats, setStats] = useState<Stats>({ pending: 0, completed: 0, externalReferral: 0, waitingList: 0, permanentCEPSI: 0 });
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [modal, setModal] = useState<'create' | 'details' | null>(null);
  const [selected, setSelected] = useState<QueueEntry | null>(null);
  const [modalError, setModalError] = useState('');
  const [form, setForm] = useState<TriageForm>({
    dataTriagem: today(), responsavel: '', resultado: 'LISTA_ESPERA', destino: '',
    modalidade: '', estagiario: '', supervisor: '', observacao: '',
  });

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
      catch { body = { message: raw }; }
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
      const params = new URLSearchParams({ status: tab, page: String(pagination.page), limit: '100' });
      if (search.trim()) params.set('search', search.trim());
      const [listResponse, statsResponse] = await Promise.all([
        request(`/triagens?${params.toString()}`),
        request('/triagens/estatisticas'),
      ]);
      setEntries(unwrapList(listResponse));
      if (listResponse?.pagination) setPagination((current) => ({ ...current, ...listResponse.pagination }));
      setStats({
        pending: Number(statsResponse?.pending ?? 0),
        completed: Number(statsResponse?.completed ?? 0),
        externalReferral: Number(statsResponse?.externalReferral ?? 0),
        waitingList: Number(statsResponse?.waitingList ?? 0),
        permanentCEPSI: Number(statsResponse?.permanentCEPSI ?? 0),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível carregar as triagens.');
    } finally {
      setLoading(false);
    }
  }, [request, tab, pagination.page, search]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!success) return;
    const timer = window.setTimeout(() => setSuccess(''), 4500);
    return () => window.clearTimeout(timer);
  }, [success]);

  const filteredEntries = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return entries;
    return entries.filter((entry) => [
      entry.paciente?.nomeCompleto, entry.paciente?.nomeSocial, entry.paciente?.cpf,
      entry.paciente?.telefone, entry.paciente?.telefoneCelular,
    ].filter(Boolean).join(' ').toLowerCase().includes(term));
  }, [entries, search]);

  function openCreate(entry: QueueEntry) {
    setSelected(entry);
    setForm({
      dataTriagem: today(), responsavel: '', resultado: 'LISTA_ESPERA', destino: '',
      modalidade: '', estagiario: '', supervisor: '', observacao: '',
    });
    setModalError('');
    setModal('create');
  }

  async function openDetails(entry: QueueEntry) {
    setSelected(entry);
    setModalError('');
    setModal('details');
    try {
      const details = await request(`/triagens/${encodeURIComponent(entry.id)}`);
      setSelected(details as QueueEntry);
    } catch (e) {
      setModal(null);
      setSelected(null);
      setError(e instanceof Error ? e.message : 'Não foi possível carregar o histórico da triagem.');
    }
  }

  function closeModal() {
    if (saving) return;
    setModal(null);
    setSelected(null);
    setModalError('');
  }

  async function submitTriage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setModalError('');

    if (!form.responsavel.trim()) {
      setModalError('Informe o profissional responsável pela triagem.');
      return;
    }
    if (form.resultado === 'ENCAMINHAMENTO_EXTERNO' && !form.destino.trim()) {
      setModalError('Informe para qual serviço a pessoa será encaminhada.');
      return;
    }
    if (form.resultado === 'PERMANENCIA_CEPSI' && (!form.modalidade || !form.estagiario.trim() || !form.supervisor.trim())) {
      setModalError('Para permanência no CEPSI, informe a modalidade, o(a) estagiário(a) e o(a) supervisor(a).');
      return;
    }
    const dataTriagem = toApiDate(form.dataTriagem);
    if (!dataTriagem) {
      setModalError('Informe uma data de triagem válida.');
      return;
    }

    try {
      setSaving(true);
      await request(`/triagens/${encodeURIComponent(selected.id)}`, {
        method: 'POST',
        body: JSON.stringify({
          dataTriagem,
          responsavel: form.responsavel.trim(),
          resultado: form.resultado,
          destino: form.resultado === 'ENCAMINHAMENTO_EXTERNO' ? form.destino.trim() : undefined,
          modalidade: form.resultado === 'PERMANENCIA_CEPSI' ? form.modalidade : undefined,
          estagiario: form.estagiario.trim() || undefined,
          supervisor: form.supervisor.trim() || undefined,
          observacao: form.observacao.trim() || undefined,
        }),
      });
      setModal(null);
      setSelected(null);
      setTab('PENDENTE');
      setSearch('');
      setSearchDraft('');
      setPagination((current) => ({ ...current, page: 1 }));

      // Reconsulta explicitamente a lista pendente mesmo quando a aba já estava ativa.
      try {
        const [pendingResponse, statsResponse] = await Promise.all([
          request('/triagens?status=PENDENTE&page=1&limit=100'),
          request('/triagens/estatisticas'),
        ]);
        setEntries(unwrapList(pendingResponse));
        if (pendingResponse?.pagination) setPagination((current) => ({ ...current, ...pendingResponse.pagination }));
        setStats({
          pending: Number(statsResponse?.pending ?? 0),
          completed: Number(statsResponse?.completed ?? 0),
          externalReferral: Number(statsResponse?.externalReferral ?? 0),
          waitingList: Number(statsResponse?.waitingList ?? 0),
          permanentCEPSI: Number(statsResponse?.permanentCEPSI ?? 0),
        });
        setSuccess('Triagem registrada. A fila foi atualizada automaticamente.');
      } catch (refreshError) {
        setSuccess('Triagem registrada, mas a lista não foi atualizada. Use o botão Atualizar.');
        setError(refreshError instanceof Error ? refreshError.message : 'Falha ao atualizar a lista de triagens.');
      }
    } catch (e) {
      setModalError(e instanceof Error ? e.message : 'Não foi possível registrar a triagem.');
    } finally {
      setSaving(false);
    }
  }

  const input = 'mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-sky-600 focus:ring-2 focus:ring-sky-100 disabled:bg-slate-100';
  const button = 'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50';
  const latestTriage = (entry: QueueEntry) => [...(entry.triagens ?? [])].sort((a, b) => new Date(b.dataTriagem).getTime() - new Date(a.dataTriagem).getTime())[0];

  return (
    <main className="min-h-full w-full bg-slate-50 p-3 md:p-6">
      <div className="mx-auto w-full max-w-[1500px] space-y-5">
        <header className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Gestão de atendimento</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Gestão de triagens</h1>
            <p className="mt-1 text-sm text-slate-500">Organize as triagens pendentes, registre os resultados e acompanhe os encaminhamentos.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/filaEspera" className={`${button} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}><ArrowLeft size={16} /> Voltar à fila</Link>
            <button type="button" onClick={() => void load()} disabled={loading} className={`${button} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}><RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Atualizar</button>
          </div>
        </header>

        {error && <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={17} className="mt-0.5 shrink-0" /><span>{error}</span><button type="button" onClick={() => setError('')} className="ml-auto" aria-label="Fechar erro"><X size={16} /></button></div>}
        {success && <div role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><Check size={17} /><span>{success}</span><button type="button" onClick={() => setSuccess('')} className="ml-auto" aria-label="Fechar confirmação"><X size={16} /></button></div>}

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {[
            { title: 'Aguardando triagem', value: stats.pending, icon: Users, color: 'text-amber-700' },
            { title: 'Triagens realizadas', value: stats.completed, icon: CheckCircle2, color: 'text-emerald-700' },
            { title: 'Encaminhamentos externos', value: stats.externalReferral, icon: ExternalLink, color: 'text-indigo-700' },
            { title: 'Permanência no CEPSI', value: stats.permanentCEPSI, icon: ClipboardCheck, color: 'text-sky-700' },
          { title: 'Na lista de espera', value: stats.waitingList, icon: Users, color: 'text-indigo-700' },
          ].map((card) => <div key={card.title} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between text-sm text-slate-500">{card.title}<card.icon size={18} className={card.color} /></div><p className="mt-2 text-2xl font-bold text-slate-900">{card.value}</p></div>)}
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div><h2 className="font-semibold text-slate-900">Registros de triagem</h2><p className="text-xs text-slate-500">{pagination.total} registro(s) nesta categoria</p></div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="flex rounded-lg border border-slate-200 p-1">
                <button type="button" onClick={() => { setTab('PENDENTE'); setPagination((current) => ({ ...current, page: 1 })); }} className={`rounded-md px-3 py-2 text-sm font-semibold ${tab === 'PENDENTE' ? 'bg-amber-50 text-amber-800' : 'text-slate-600 hover:bg-slate-50'}`}>Pendentes</button>
                <button type="button" onClick={() => { setTab('REALIZADA'); setPagination((current) => ({ ...current, page: 1 })); }} className={`rounded-md px-3 py-2 text-sm font-semibold ${tab === 'REALIZADA' ? 'bg-emerald-50 text-emerald-800' : 'text-slate-600 hover:bg-slate-50'}`}>Realizadas</button>
              </div>
              <form onSubmit={(event) => { event.preventDefault(); setSearch(searchDraft); setPagination((current) => ({ ...current, page: 1 })); }} className="flex gap-2">
                <div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className={`${input} mt-0 min-w-[220px] pl-9`} placeholder="Buscar paciente, CPF ou telefone" value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)} /></div>
                <button className={`${button} bg-[#075078] text-white hover:bg-[#063d5d]`}>Buscar</button>
              </form>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr>
                <th className="px-4 py-3">Paciente</th><th className="px-4 py-3">Entrada na fila</th><th className="px-4 py-3">Tempo de espera</th><th className="px-4 py-3">Situação</th>
                {tab === 'REALIZADA' && <><th className="px-4 py-3">Data da triagem</th><th className="px-4 py-3">Resultado</th><th className="px-4 py-3">Responsável</th></>}
                <th className="px-4 py-3 text-right">Ação</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? <tr><td colSpan={tab === 'REALIZADA' ? 8 : 5} className="px-4 py-12 text-center text-slate-500">Carregando triagens...</td></tr>
                  : !filteredEntries.length ? <tr><td colSpan={tab === 'REALIZADA' ? 8 : 5} className="px-4 py-12 text-center text-slate-500">{tab === 'PENDENTE' ? 'Não há pacientes aguardando triagem.' : 'Nenhuma triagem realizada encontrada.'}</td></tr>
                    : filteredEntries.map((entry) => {
                      const triage = latestTriage(entry);
                      return <tr key={entry.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3"><p className="font-semibold text-slate-800">{entry.paciente?.nomeSocial || entry.paciente?.nomeCompleto || 'Paciente'}</p><p className="text-xs text-slate-400">{entry.paciente?.cpf || 'CPF não informado'} · {entry.paciente?.telefoneCelular || entry.paciente?.telefone || 'Sem telefone'}</p></td>
                        <td className="px-4 py-3 text-slate-600">{dateBR(entry.dataEntrada)}</td>
                        <td className="px-4 py-3 font-semibold text-slate-800">{daysWaiting(entry.dataEntrada)} dia(s)</td>
                        <td className="px-4 py-3"><span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800">{entry.situacao === 'AGUARDANDO_VAGA' ? 'Aguardando vaga' : entry.situacao === 'ENCAMINHADO_OUTRO_SERVICO' ? 'Encaminhado' : 'Aguardando triagem'}</span></td>
                        {tab === 'REALIZADA' && <><td className="px-4 py-3 text-slate-600">{dateBR(triage?.dataTriagem || entry.triagemEm)}</td><td className="px-4 py-3 text-slate-600">{resultLabel(triage?.resultado)}</td><td className="px-4 py-3 text-slate-600">{triage?.responsavel || entry.triagemResponsavel || '—'}</td></>}
                        <td className="px-4 py-3"><div className="flex justify-end">{tab === 'PENDENTE' ? <button type="button" onClick={() => openCreate(entry)} className={`${button} bg-[#075078] text-white hover:bg-[#063d5d]`}><ClipboardCheck size={16} /> Registrar triagem</button> : <button type="button" onClick={() => void openDetails(entry)} className={`${button} border border-slate-200 text-slate-700 hover:bg-slate-50`}><History size={16} /> Ver triagem</button>}</div></td>
                      </tr>;
                    })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm text-slate-500"><span>Página {pagination.page} de {Math.max(1, pagination.totalPages)}</span><div className="flex gap-2"><button type="button" disabled={pagination.page <= 1 || loading} onClick={() => setPagination((current) => ({ ...current, page: current.page - 1 }))} className={`${button} border border-slate-200`}><ChevronLeft size={16} /> Anterior</button><button type="button" disabled={pagination.page >= pagination.totalPages || loading} onClick={() => setPagination((current) => ({ ...current, page: current.page + 1 }))} className={`${button} border border-slate-200`}>Próxima <ChevronRight size={16} /></button></div></div>
        </section>

        <p className="text-xs text-slate-500">A fila de espera continua controlando a entrada e o tempo de espera. O resultado da triagem atualiza a situação da fila conforme o encaminhamento registrado.</p>
      </div>

      {modal === 'create' && selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3">
          <form onSubmit={submitTriage} className="max-h-[94vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-900">Registrar triagem</h2><p className="text-sm text-slate-500">{selected.paciente?.nomeSocial || selected.paciente?.nomeCompleto} · Entrada em {dateBR(selected.dataEntrada)}</p></div><button type="button" onClick={closeModal} disabled={saving} aria-label="Fechar" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X /></button></div>
            {modalError && <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={17} /><span>{modalError}</span></div>}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold">Data da triagem *<input type="date" required max={today()} className={input} value={form.dataTriagem} onChange={(event) => setForm((current) => ({ ...current, dataTriagem: event.target.value }))} /></label>
              <label className="block text-sm font-semibold">Profissional responsável *<input required maxLength={160} className={input} value={form.responsavel} onChange={(event) => setForm((current) => ({ ...current, responsavel: event.target.value }))} placeholder="Nome do profissional" /></label>
            </div>
            <label className="block text-sm font-semibold">Resultado da triagem *<select required className={input} value={form.resultado} onChange={(event) => setForm((current) => ({ ...current, resultado: event.target.value, destino: '', modalidade: '' }))}>{RESULTADOS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
            {form.resultado === 'ENCAMINHAMENTO_EXTERNO' && <label className="block text-sm font-semibold">Serviço para encaminhamento *<input required maxLength={200} className={input} value={form.destino} onChange={(event) => setForm((current) => ({ ...current, destino: event.target.value }))} placeholder="Nome do serviço ou instituição" /></label>}
            {form.resultado === 'PERMANENCIA_CEPSI' && <>
              <label className="block text-sm font-semibold">Modalidade de atendimento no CEPSI *<select required className={input} value={form.modalidade} onChange={(event) => setForm((current) => ({ ...current, modalidade: event.target.value }))}><option value="">Selecione a modalidade</option>{MODALIDADES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
              <div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm font-semibold">Estagiário(a) designado(a) *<input required maxLength={160} className={input} value={form.estagiario} onChange={(event) => setForm((current) => ({ ...current, estagiario: event.target.value }))} placeholder="Nome do(a) estagiário(a)" /></label><label className="block text-sm font-semibold">Supervisor(a) designado(a) *<input required maxLength={160} className={input} value={form.supervisor} onChange={(event) => setForm((current) => ({ ...current, supervisor: event.target.value }))} placeholder="Nome do(a) supervisor(a)" /></label></div>
            </>}
            <label className="block text-sm font-semibold">Observações da triagem<textarea rows={4} maxLength={4000} className={input} value={form.observacao} onChange={(event) => setForm((current) => ({ ...current, observacao: event.target.value }))} placeholder="Registre informações administrativas relevantes para o encaminhamento" /></label>
            {form.resultado === 'ENCAMINHAMENTO_EXTERNO' && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Ao confirmar, a entrada será encerrada na fila com a situação “Encaminhado a outro serviço”.</p>}
            {(form.resultado === 'LISTA_ESPERA' || form.resultado === 'PERMANENCIA_CEPSI') && <p className="rounded-lg border border-sky-100 bg-sky-50 p-3 text-sm text-sky-800">Ao confirmar, a triagem será concluída e o paciente ficará aguardando vaga para a próxima etapa.</p>}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3"><button type="button" onClick={closeModal} disabled={saving} className={`${button} border border-slate-200 text-slate-600 hover:bg-slate-50`}>Cancelar</button><button disabled={saving} className={`${button} bg-[#075078] text-white hover:bg-[#063d5d]`}>{saving ? 'Salvando...' : 'Concluir triagem'}</button></div>
          </form>
        </div>
      )}

      {modal === 'details' && selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3"><section role="dialog" aria-modal="true" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-900">Histórico de triagens</h2><p className="text-sm text-slate-500">{selected.paciente?.nomeSocial || selected.paciente?.nomeCompleto}</p></div><button type="button" onClick={closeModal} aria-label="Fechar histórico" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X /></button></div>
          {!selected.triagens?.length ? (
            selected.passouTriagem && selected.triagemEm ? (
              <article className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
                <p className="font-semibold text-amber-900">Triagem registrada antes do novo módulo</p>
                <p className="mt-1 text-sm text-amber-800">{dateBR(selected.triagemEm)} · {selected.triagemResponsavel || 'Responsável não informado'}</p>
                {selected.triagemObservacao && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{selected.triagemObservacao}</p>}
                <p className="mt-2 text-xs text-amber-800">O registro antigo não possui os campos de resultado e encaminhamento da nova gestão de triagens.</p>
              </article>
            ) : <p className="mt-4 rounded-lg border border-dashed border-slate-200 p-4 text-sm text-slate-500">Nenhum registro de triagem foi encontrado.</p>
          ) : <div className="mt-4 space-y-3">{selected.triagens.map((item) => <article key={item.id} className="rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold text-slate-900">{dateBR(item.dataTriagem)} · {resultLabel(item.resultado)}</p><span className="text-xs text-slate-500">{item.responsavel}</span></div>{item.destino && <p className="mt-2 text-sm text-slate-700"><strong>Encaminhamento:</strong> {item.destino}</p>}{item.modalidade && <p className="mt-1 text-sm text-slate-700"><strong>Modalidade:</strong> {modalityLabel(item.modalidade)}</p>}{item.estagiario && <p className="mt-1 text-sm text-slate-700"><strong>Estagiário(a):</strong> {item.estagiario}</p>}{item.supervisor && <p className="mt-1 text-sm text-slate-700"><strong>Supervisor(a):</strong> {item.supervisor}</p>}{item.observacao && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{item.observacao}</p>}</article>)}</div>}
          <div className="mt-5 flex justify-end border-t border-slate-100 pt-3"><button type="button" onClick={closeModal} className={`${button} border border-slate-200 text-slate-700`}>Fechar</button></div>
        </section></div>
      )}
    </main>
  );
}
