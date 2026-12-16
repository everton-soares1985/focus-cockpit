import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BriefcaseBusiness, Pencil, Plus } from 'lucide-react';
import { getDb } from '../database/db';
import { Button } from '../design-system/components/Button';
import { Input } from '../design-system/components/Input';
import { Select } from '../design-system/components/Select';
import { Textarea } from '../design-system/components/Textarea';
import { Modal } from '../design-system/components/Modal';
import { FeedbackMessage, getErrorMessage } from '../design-system/components/FeedbackMessage';
import { listOpportunities, saveOpportunity, type Opportunity, type OpportunityDraft } from './opportunityRepository';

const kindLabels = { client: 'Clientes / Freela', job: 'Emprego' } as const;
const statusLabels = {
  idea: 'Ideia', scheduled: 'Marcada', waiting: 'Aguardando resposta', later: 'Para retomar', closed: 'Encerrada',
} as const;
const groups = [
  { title: 'Próximas ações', statuses: ['idea', 'scheduled'] },
  { title: 'Aguardando resposta', statuses: ['waiting'] },
  { title: 'Para mais adiante', statuses: ['later'] },
  { title: 'Encerradas', statuses: ['closed'] },
];
const queryKey = ['focus', 'opportunities'] as const;
const emptyDraft: OpportunityDraft = {
  title: '', kind: 'client', status: 'idea', next_action: '', follow_up_on: '', notes: '',
};

function displayDate(value: string) {
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

export function OpportunitiesBlock() {
  const [filter, setFilter] = useState<'all' | Opportunity['kind']>('all');
  const [showClosed, setShowClosed] = useState(false);
  const [editing, setEditing] = useState<Opportunity | 'new' | null>(null);
  const query = useQuery({ queryKey, queryFn: async () => listOpportunities(await getDb()) });
  const items = (query.data ?? []).filter((entry) => (
    (filter === 'all' || entry.kind === filter) && (showClosed || entry.status !== 'closed')
  ));

  return (
    <section aria-labelledby="focus-opportunities-heading" className="min-w-0 rounded-xl border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="focus-opportunities-heading" className="flex items-center gap-2 text-lg font-semibold">
          <BriefcaseBusiness className="h-5 w-5 text-lane-a" aria-hidden="true" /> Oportunidades
        </h2>
        <Button size="sm" onClick={() => setEditing('new')} className="gap-1.5">
          <Plus className="h-4 w-4" aria-hidden="true" /> Nova oportunidade
        </Button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar oportunidades">
        {(['all', 'client', 'job'] as const).map((kind) => (
          <Button key={kind} size="sm" variant={filter === kind ? 'primary' : 'ghost'} aria-pressed={filter === kind} onClick={() => setFilter(kind)}>
            {kind === 'all' ? 'Todas' : kindLabels[kind]}
          </Button>
        ))}
        <label className="inline-flex items-center gap-2 px-2 text-sm text-text-muted">
          <input type="checkbox" checked={showClosed} onChange={(event) => setShowClosed(event.target.checked)} />
          Mostrar encerradas
        </label>
      </div>
      {query.isError ? (
        <div className="mt-3 space-y-2">
          <FeedbackMessage message="Não foi possível carregar as oportunidades." />
          <Button size="sm" onClick={() => void query.refetch()}>Tentar novamente</Button>
        </div>
      ) : query.isPending ? (
        <p role="status" className="mt-4 text-sm text-text-muted">Carregando oportunidades...</p>
      ) : items.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-border p-4 text-sm text-text-muted">
          {query.data?.length ? 'Nenhuma oportunidade neste filtro.' : 'Nenhuma oportunidade cadastrada.'}
        </p>
      ) : groups.map(({ title, statuses }) => {
        const entries = items.filter((entry) => statuses.includes(entry.status));
        if (!entries.length) return null;
        return (
          <div key={title} className="mt-4">
            <h3 className="mb-2 text-sm font-semibold text-text-muted">{title}</h3>
            <ul className="space-y-2">
              {entries.map((entry) => (
                <li key={entry.id} className="flex items-start gap-2 rounded-lg border border-border bg-surface-raised p-3">
                  <div className="min-w-0 flex-1 wrap-anywhere">
                    <p className="text-base font-semibold leading-snug">{entry.title}</p>
                    <p className="mt-1 text-xs text-text-muted">{kindLabels[entry.kind]} · {statusLabels[entry.status]}</p>
                    {entry.next_action && <p className="mt-1.5 text-base leading-snug">{entry.next_action}</p>}
                    {entry.follow_up_on && <p className="mt-1 text-sm text-lane-a">Retomar em <time dateTime={entry.follow_up_on}>{displayDate(entry.follow_up_on)}</time></p>}
                  </div>
                  <Button size="icon" variant="ghost" onClick={() => setEditing(entry)} aria-label={`Editar ${entry.title}`}>
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {editing && <OpportunityEditor entry={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

function OpportunityEditor({ entry, onClose }: { entry?: Opportunity; onClose: () => void }) {
  const [draft, setDraft] = useState<OpportunityDraft>(entry ?? emptyDraft);
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: async () => saveOpportunity(await getDb(), draft, entry?.id),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey });
      onClose();
    },
  });
  const close = () => { if (!mutation.isPending) onClose(); };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!mutation.isPending) mutation.mutate();
  };
  const update = <K extends keyof OpportunityDraft>(key: K, value: OpportunityDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  return (
    <Modal isOpen onClose={close} title={entry ? 'Editar oportunidade' : 'Nova oportunidade'}>
      <form onSubmit={submit} className="space-y-3">
        <label className="block space-y-1 text-sm">
          <span>Nome</span>
          <Input required maxLength={120} value={draft.title} onChange={(event) => update('title', event.target.value)} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1 text-sm">
            <span>Tipo</span>
            <Select value={draft.kind} onChange={(event) => update('kind', event.target.value as Opportunity['kind'])}>
              {Object.entries(kindLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
          </label>
          <label className="block space-y-1 text-sm">
            <span>Situação</span>
            <Select value={draft.status} onChange={(event) => update('status', event.target.value as Opportunity['status'])}>
              {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
          </label>
        </div>
        <label className="block space-y-1 text-sm">
          <span>Próximo passo</span>
          <Input maxLength={240} value={draft.next_action} onChange={(event) => update('next_action', event.target.value)} />
        </label>
        <label className="block space-y-1 text-sm">
          <span>Data de retorno (opcional)</span>
          <Input type="date" value={draft.follow_up_on ?? ''} onChange={(event) => update('follow_up_on', event.target.value)} />
        </label>
        <label className="block space-y-1 text-sm">
          <span>Nota (opcional)</span>
          <Textarea rows={3} maxLength={2000} value={draft.notes} onChange={(event) => update('notes', event.target.value)} />
        </label>
        {mutation.isError && <FeedbackMessage message={getErrorMessage(mutation.error, 'Não foi possível salvar a oportunidade.')} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" disabled={mutation.isPending} onClick={close}>Cancelar</Button>
          <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Salvando...' : 'Salvar'}</Button>
        </div>
      </form>
    </Modal>
  );
}
