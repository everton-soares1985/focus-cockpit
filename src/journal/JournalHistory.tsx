import { useDeferredValue, useMemo, useState } from 'react';
import { addMonths, format, startOfMonth } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ChevronRight, Search } from 'lucide-react';
import { Button } from '../design-system/components/Button';
import { FeedbackMessage } from '../design-system/components/FeedbackMessage';
import { Input } from '../design-system/components/Input';
import { fromJournalDate, toJournalDate } from './journalDate';
import { describeJournalEntry, findJournalExcerpt, journalSearchPattern } from './journalHistoryText';
import { useJournalHistory } from './journalHooks';
import { JournalMarkdownPreview } from './JournalMarkdownPreview';

export function JournalHistory({
  month,
  onOpenDay,
}: {
  month: Date;
  onOpenDay: (date: Date) => void;
}) {
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState(false);
  const term = useDeferredValue(search.trim());
  const bounds = term ? undefined : {
    start: toJournalDate(startOfMonth(month)),
    end: toJournalDate(startOfMonth(addMonths(month, 1))),
  };
  const history = useJournalHistory(bounds);
  const items = useMemo(() => {
    const pattern = journalSearchPattern(term);
    return (history.data ?? []).flatMap((entry) => {
      const match = pattern ? findJournalExcerpt(entry.summary, entry.contentMd, pattern) : null;
      return !pattern || match ? [{ entry, match }] : [];
    });
  }, [history.data, term]);
  const monthLabel = format(month, "MMMM 'de' yyyy", { locale: ptBR });

  return (
    <div className="space-y-4 p-5">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-text-muted" aria-hidden="true" />
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          maxLength={160}
          aria-label="Buscar em todos os meses"
          placeholder="Buscar em todos os meses..."
          className="pl-9"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold first-letter:uppercase">
          {term ? 'Resultados de todos os meses' : monthLabel}
        </h2>
        {!term && items.length > 0 && (
          <Button size="sm" variant="secondary" onClick={() => setExpanded(!expanded)} aria-pressed={expanded}>
            {expanded ? 'Recolher tudo' : 'Expandir tudo'}
          </Button>
        )}
      </div>

      {history.isError ? (
        <div className="space-y-2">
          <FeedbackMessage message="Não foi possível carregar o histórico do Diário." />
          <Button size="sm" onClick={() => void history.refetch()}>Tentar novamente</Button>
        </div>
      ) : history.isPending ? (
        <p role="status" className="text-sm text-text-muted">Carregando anotações...</p>
      ) : items.length === 0 ? (
        <p role="status" className="rounded-lg border border-dashed border-border p-4 text-sm text-text-muted">
          {term ? 'Nenhuma anotação encontrada.' : 'Nenhuma anotação neste mês.'}
        </p>
      ) : (
        <ul className="space-y-2" aria-label={term ? 'Resultados da busca' : 'Anotações do mês'}>
          {items.map(({ entry, match }) => {
            const date = fromJournalDate(entry.entryDate);
            const { title, excerpt } = describeJournalEntry(entry.summary, entry.contentMd);
            return (
              <li key={entry.entryDate} className="rounded-lg border border-border bg-surface-raised">
                <Button
                  variant="ghost"
                  onClick={() => onOpenDay(date)}
                  className="h-auto min-h-11 w-full justify-start gap-3 whitespace-normal px-4 text-left text-text"
                >
                  <time dateTime={entry.entryDate} className="shrink-0 text-xs font-semibold text-lane-a">
                    {format(date, "d 'de' MMM, yyyy", { locale: ptBR })}
                  </time>
                  <span className="min-w-0 flex-1 wrap-anywhere">{title}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
                </Button>
                {match ? (
                  <p className="wrap-anywhere px-4 pb-3 text-sm text-text-muted">
                    {match.before}<mark className="rounded bg-lane-a/20 px-0.5 text-lane-a">{match.match}</mark>{match.after}
                  </p>
                ) : expanded && entry.contentMd.trim() ? (
                  <div className="px-4 pb-3"><JournalMarkdownPreview content={entry.contentMd} compact /></div>
                ) : excerpt ? (
                  <p className="wrap-anywhere px-4 pb-3 text-sm text-text-muted">{excerpt}</p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
