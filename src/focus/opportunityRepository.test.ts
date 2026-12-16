import type Database from '@tauri-apps/plugin-sql';
import { expect, test, vi } from 'vitest';
import { saveOpportunity, type OpportunityDraft } from './opportunityRepository';

const draft: OpportunityDraft = {
  title: '  Conversa com cliente  ', kind: 'client', status: 'idea',
  next_action: 'Preparar proposta', follow_up_on: '', notes: '',
};

test('salva uma oportunidade com parâmetros e data opcional', async () => {
  const execute = vi.fn().mockResolvedValue({ rowsAffected: 1 });
  await saveOpportunity({ execute } as unknown as Database, draft);
  expect(execute).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('INSERT INTO opportunities'),
    ['Conversa com cliente', 'client', 'idea', 'Preparar proposta', null, '', expect.any(String)]);
});

test('encerra uma oportunidade sem excluí-la', async () => {
  const execute = vi.fn().mockResolvedValue({ rowsAffected: 1 });
  await saveOpportunity({ execute } as unknown as Database, { ...draft, status: 'closed' }, 'test-id');
  expect(execute).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('WHERE id=$7'),
    ['Conversa com cliente', 'client', 'closed', 'Preparar proposta', null, '', 'test-id']);
});

test('não escreve quando o título está vazio ou a data é inválida', async () => {
  const execute = vi.fn();
  const db = { execute } as unknown as Database;
  await expect(saveOpportunity(db, { ...draft, title: ' ' })).rejects.toThrow();
  await expect(saveOpportunity(db, { ...draft, follow_up_on: '2026-02-31' })).rejects.toThrow();
  expect(execute).not.toHaveBeenCalled();
});
