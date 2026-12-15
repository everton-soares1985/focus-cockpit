import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../app/queryKeys';
import { getDb } from '../database/db';
import {
  getJournalEntry,
  listJournalEntryDates,
  listJournalHistory,
  saveJournalEntry,
} from './journalRepository';
import type { JournalEntryDraftInput } from './journalSchema';

export function useJournalEntry(entryDate: string) {
  return useQuery({
    queryKey: [...queryKeys.journalEntries, entryDate],
    queryFn: async () => getJournalEntry(await getDb(), entryDate),
  });
}
export function useJournalEntryDates() {
  return useQuery({
    queryKey: queryKeys.journalEntryDates,
    queryFn: async () => listJournalEntryDates(await getDb()),
  });
}

export function useJournalHistory(month?: { start: string; end: string }) {
  return useQuery({
    queryKey: [...queryKeys.journalHistory, month ?? 'all'],
    queryFn: async () => listJournalHistory(await getDb(), month),
  });
}

export function useSaveJournalEntry() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: JournalEntryDraftInput) =>
      saveJournalEntry(await getDb(), input),
    onSuccess: async (entry) => {
      client.setQueryData(
        [...queryKeys.journalEntries, entry.entryDate],
        entry,
      );
      await Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.journalEntryDates }),
        client.invalidateQueries({ queryKey: queryKeys.journalHistory }),
      ]);
    },
  });
}
