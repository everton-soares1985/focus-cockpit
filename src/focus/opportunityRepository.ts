import type Database from '@tauri-apps/plugin-sql';
import { z } from 'zod';

export const opportunitySchema = z.object({
  title: z.string().trim().min(1, 'Informe o nome da oportunidade.').max(120),
  kind: z.enum(['client', 'job']),
  status: z.enum(['idea', 'scheduled', 'waiting', 'later', 'closed']),
  next_action: z.string().trim().max(240),
  follow_up_on: z.iso.date().or(z.literal('')).nullable(),
  notes: z.string().trim().max(2000),
});

export type OpportunityDraft = z.infer<typeof opportunitySchema>;
export type Opportunity = OpportunityDraft & { id: string };

export function listOpportunities(db: Database) {
  return db.select<Opportunity[]>(
    'SELECT id, title, kind, status, next_action, follow_up_on, notes FROM opportunities ORDER BY follow_up_on IS NULL, follow_up_on, title COLLATE NOCASE',
  );
}

export async function saveOpportunity(db: Database, input: OpportunityDraft, id?: string) {
  const draft = opportunitySchema.parse(input);
  const values = [draft.title, draft.kind, draft.status, draft.next_action, draft.follow_up_on || null, draft.notes];
  if (id) {
    const result = await db.execute(
      'UPDATE opportunities SET title=$1, kind=$2, status=$3, next_action=$4, follow_up_on=$5, notes=$6 WHERE id=$7',
      [...values, id],
    );
    if (result.rowsAffected !== 1) throw new Error('Oportunidade não encontrada.');
  } else {
    await db.execute(
      'INSERT INTO opportunities (title, kind, status, next_action, follow_up_on, notes, id) VALUES ($1, $2, $3, $4, $5, $6, $7)',
      [...values, crypto.randomUUID()],
    );
  }
}
