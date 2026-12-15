'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CalendarClock, Save, Plus, Trash2, Ban, RefreshCw } from 'lucide-react';
import Link from 'next/link';

const API = process.env.NEXT_PUBLIC_BACKEND_URL;
const DAYS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
type Professional = { id: number; nome: string; funcoes: string[] };
type Slot = { diaSemana: number; horaInicio: string; horaFim: string; ativo: boolean };
type Block = { id: string; profissionalId: number; dataInicio: string; dataFim: string; motivo: string; profissional: { nome: string } };

export default function DisponibilidadePage() {
  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [professionalId, setProfessionalId] = useState('');
  const [slots, setSlots] = useState<Slot[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [blockStart, setBlockStart] = useState('');
  const [blockEnd, setBlockEnd] = useState('');
  const [blockReason, setBlockReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const request = useCallback(async (path: string, init?: RequestInit) => {
    if (!API) throw new Error('NEXT_PUBLIC_BACKEND_URL não configurada.');
    const response = await fetch(`${API}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers }, credentials: 'include' });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(Array.isArray(data?.message) ? data.message.join(', ') : data?.message || 'Falha na requisição.');
    return data;
  }, []);

  const load = useCallback(async () => {
    try {
      const [staff, agendaBlocks] = await Promise.all([request('/agendamentos/profissionais'), request('/agendamentos/bloqueios')]);
      setProfessionals(Array.isArray(staff) ? staff : staff?.data ?? []);
      setBlocks(Array.isArray(agendaBlocks) ? agendaBlocks : agendaBlocks?.data ?? []);
    } catch (e) { setError(e instanceof Error ? e.message : 'Erro ao carregar disponibilidade.'); }
  }, [request]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!professionalId) { setSlots([]); return; }
    request(`/agendamentos/horarios-trabalho?profissionalId=${professionalId}`).then((data) => setSlots(Array.isArray(data) ? data.map((s: any) => ({ diaSemana: s.diaSemana, horaInicio: s.horaInicio, horaFim: s.horaFim, ativo: s.ativo })) : []))
      .catch((e) => setError(e instanceof Error ? e.message : 'Erro ao carregar horários.'));
  }, [professionalId, request]);

  function addSlot(day: number) { setSlots((old) => [...old, { diaSemana: day, horaInicio: '08:00', horaFim: '12:00', ativo: true }]); }
  function updateSlot(index: number, patch: Partial<Slot>) { setSlots((old) => old.map((s, i) => i === index ? { ...s, ...patch } : s)); }

  async function saveSlots() {
    if (!professionalId) return;
    setSaving(true); setError(''); setSuccess('');
    try {
      await request(`/agendamentos/horarios-trabalho/${professionalId}`, { method: 'POST', body: JSON.stringify({ horarios: slots }) });
      setSuccess('Horários de trabalho salvos.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível salvar.'); }
    finally { setSaving(false); }
  }

  async function addBlock(e: React.FormEvent) {
    e.preventDefault(); if (!professionalId) return;
    setSaving(true); setError(''); setSuccess('');
    try {
      await request('/agendamentos/bloqueios', { method: 'POST', body: JSON.stringify({ profissionalId: Number(professionalId), dataInicio: new Date(blockStart).toISOString(), dataFim: new Date(blockEnd).toISOString(), motivo: blockReason }) });
      setBlockStart(''); setBlockEnd(''); setBlockReason(''); setSuccess('Bloqueio cadastrado.'); await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível cadastrar o bloqueio.'); }
    finally { setSaving(false); }
  }

  async function removeBlock(id: string) {
    if (!window.confirm('Deseja realmente remover este bloqueio?')) return;
    try { await request(`/agendamentos/bloqueios/${id}`, { method: 'DELETE' }); await load(); setSuccess('Bloqueio removido.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível remover o bloqueio.'); }
  }

  return <main className="min-h-full bg-slate-50 p-4 md:p-6"><div className="mx-auto max-w-5xl space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-5"><div><Link href="/Agendamentos" className="mb-2 inline-flex items-center gap-2 text-sm font-semibold text-sky-700"><ArrowLeft size={16}/> Voltar aos agendamentos</Link><h1 className="text-2xl font-bold text-slate-900">Disponibilidade da equipe</h1><p className="mt-1 text-sm text-slate-500">Cadastre jornadas semanais e bloqueios pontuais dos profissionais.</p></div><button onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border px-4 py-3 font-semibold"><RefreshCw size={16}/> Atualizar</button></header>
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}{success && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{success}</p>}
    <section className="rounded-2xl border bg-white p-5 shadow-sm"><label className="block text-sm font-bold text-slate-700">Profissional<select value={professionalId} onChange={(e) => setProfessionalId(e.target.value)} className="mt-2 w-full rounded-lg border p-3"><option value="">Selecione...</option>{professionals.map((p) => <option key={p.id} value={p.id}>{p.nome} — {p.funcoes.join(', ')}</option>)}</select></label></section>
    {professionalId && <>
      <section className="rounded-2xl border bg-white p-5 shadow-sm"><div className="mb-4 flex items-center justify-between gap-2"><div><h2 className="flex items-center gap-2 text-lg font-bold"><CalendarClock size={19}/> Jornada semanal</h2><p className="text-sm text-slate-500">Cadastre uma ou mais faixas por dia. O agendamento precisa caber integralmente em uma faixa.</p></div><button onClick={() => void saveSlots()} disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-sky-800 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><Save size={16}/>{saving ? 'Salvando...' : 'Salvar horários'}</button></div>
        <div className="space-y-3">{DAYS.map((day, index) => <div key={day} className="rounded-xl border p-3"><div className="mb-2 flex items-center justify-between"><strong className="text-sm">{day}</strong><button onClick={() => addSlot(index)} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-bold"><Plus size={14}/> Adicionar faixa</button></div>{slots.map((slot, slotIndex) => slot.diaSemana === index && <div key={`${slotIndex}-${index}`} className="mb-2 flex flex-wrap items-center gap-2"><input aria-label="Início" type="time" value={slot.horaInicio} onChange={(e) => updateSlot(slotIndex, { horaInicio: e.target.value })} className="rounded-lg border p-2"/><span className="text-sm text-slate-500">até</span><input aria-label="Fim" type="time" value={slot.horaFim} onChange={(e) => updateSlot(slotIndex, { horaFim: e.target.value })} className="rounded-lg border p-2"/><button onClick={() => setSlots((old) => old.filter((_, i) => i !== slotIndex))} className="rounded-lg p-2 text-red-700 hover:bg-red-50" aria-label="Remover faixa"><Trash2 size={17}/></button></div>)}{!slots.some((s) => s.diaSemana === index) && <p className="text-xs text-slate-400">Sem expediente cadastrado.</p>}</div>)}</div>
      </section>
      <section className="rounded-2xl border bg-white p-5 shadow-sm"><h2 className="mb-1 flex items-center gap-2 text-lg font-bold"><Ban size={19}/> Ausências e bloqueios</h2><p className="mb-4 text-sm text-slate-500">Use para férias, licenças, reuniões ou indisponibilidades pontuais.</p><form onSubmit={addBlock} className="grid gap-3 md:grid-cols-2"><label className="text-sm font-semibold">Início<input required type="datetime-local" value={blockStart} onChange={(e) => setBlockStart(e.target.value)} className="mt-1 w-full rounded-lg border p-3"/></label><label className="text-sm font-semibold">Fim<input required type="datetime-local" value={blockEnd} onChange={(e) => setBlockEnd(e.target.value)} className="mt-1 w-full rounded-lg border p-3"/></label><label className="text-sm font-semibold md:col-span-2">Motivo<input required minLength={3} value={blockReason} onChange={(e) => setBlockReason(e.target.value)} className="mt-1 w-full rounded-lg border p-3" placeholder="Ex.: férias, reunião, licença..."/></label><div className="md:col-span-2"><button disabled={saving || !blockStart || !blockEnd || !blockReason.trim()} className="rounded-lg bg-slate-800 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">Cadastrar bloqueio</button></div></form>
        <div className="mt-5 space-y-2">{blocks.filter((b) => b.profissionalId === Number(professionalId)).map((b) => <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"><div><p className="font-semibold">{b.motivo}</p><p className="text-xs text-slate-500">{new Date(b.dataInicio).toLocaleString('pt-BR')} até {new Date(b.dataFim).toLocaleString('pt-BR')}</p></div><button onClick={() => void removeBlock(b.id)} className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700"><Trash2 size={15}/> Remover</button></div>)}{!blocks.some((b) => b.profissionalId === Number(professionalId)) && <p className="text-sm text-slate-400">Nenhum bloqueio cadastrado para este profissional.</p>}</div>
      </section>
    </>}
  </div></main>;
}
