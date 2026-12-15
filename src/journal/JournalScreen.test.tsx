import type Database from '@tauri-apps/plugin-sql';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { getDb } from '../database/db';
import JournalScreen from './JournalScreen';

vi.mock('../database/db', () => ({ getDb: vi.fn() }));

const existingEntries = [
  { entry_date: '2026-12-15', summary: 'Hoje:', content_md: '## Tarefas\n- Revisar o portfólio.\n- Enviar o link.' },
  { entry_date: '2026-12-14', summary: 'Estudo de inglês', content_md: 'Pratiquei a apresentação.' },
  { entry_date: '2026-11-28', summary: '', content_md: 'Primeira simulação.\nPratiquei perguntas de entrevista.' },
].map((entry) => ({
  ...entry, id: entry.entry_date, created_at: '', updated_at: '',
}));

function setup({ failSave = false } = {}) {
  const entries = existingEntries.map((entry) => ({ ...entry }));
  const select = vi.fn(async (sql: string, args: string[] = []) => {
    if (sql.includes('WHERE entry_date =')) return entries.filter((entry) => entry.entry_date === args[0]);
    if (sql.includes('entry_date >=')) return entries.filter((entry) => entry.entry_date >= args[0] && entry.entry_date < args[1]);
    return entries;
  });
  const execute = vi.fn(async (_sql: string, args: string[]) => {
    if (failSave) throw new Error('Falha simulada');
    const entry = entries.find((row) => row.entry_date === args[1]);
    if (!entry) throw new Error('Data inesperada');
    entry.summary = args[2];
    entry.content_md = args[3];
    return { rowsAffected: 1 };
  });
  vi.mocked(getDb).mockResolvedValue({ select, execute } as unknown as Database);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><JournalScreen /></QueryClientProvider>);
  return { select, execute };
}

beforeEach(() => {
  vi.setSystemTime(new Date(2026, 11, 15, 12));
  return () => vi.useRealTimers();
});

test('lê o mês, expande as notas e busca no texto de outros meses sem escrever no banco', async () => {
  const { execute } = setup();
  await screen.findByRole('textbox', { name: 'Anotação Markdown do dia' });
  fireEvent.click(screen.getByRole('button', { name: 'Histórico' }));
  expect(await screen.findByText('Revisar o portfólio.')).toBeTruthy();
  expect(screen.queryByText('Enviar o link.')).toBeNull();
  expect(screen.queryByText('Primeira simulação.')).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Expandir tudo' }));
  expect(screen.getByText('Enviar o link.')).toBeTruthy();
  expect(screen.getByText('Pratiquei a apresentação.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Recolher tudo' }));
  expect(screen.queryByText('Enviar o link.')).toBeNull();

  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'ENTREVISTA' } });
  expect((await screen.findByText('entrevista', { selector: 'mark' })).tagName).toBe('MARK');
  fireEvent.click(screen.getByRole('button', { name: /28 de nov/ }));
  expect(await screen.findByDisplayValue(/Primeira simulação/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Dia' }).getAttribute('aria-pressed')).toBe('true');
  expect(execute).not.toHaveBeenCalled();
});

test('salva o rascunho antes de abrir o Histórico e mostra o texto atualizado', async () => {
  const { execute } = setup();
  const editor = await screen.findByRole('textbox', { name: 'Anotação Markdown do dia' });
  fireEvent.change(editor, { target: { value: 'Anotação atualizada.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Histórico' }));
  expect(await screen.findByText('Anotação atualizada.')).toBeTruthy();
  expect(execute).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('INSERT INTO journal_entries'),
    expect.arrayContaining(['2026-12-15', 'Anotação atualizada.']));
});

test('em caso de falha não fecha o editor nem descarta o rascunho', async () => {
  setup({ failSave: true });
  const editor = await screen.findByRole('textbox', { name: 'Anotação Markdown do dia' });
  fireEvent.change(editor, { target: { value: 'Texto ainda não salvo.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Histórico' }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Falha simulada'));
  expect(screen.getByDisplayValue('Texto ainda não salvo.')).toBeTruthy();
  expect(screen.queryByRole('searchbox')).toBeNull();
});
