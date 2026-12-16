import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type Database from '@tauri-apps/plugin-sql';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { getDb } from '../database/db';
import { OpportunitiesBlock } from './OpportunitiesBlock';

vi.mock('../database/db', () => ({ getDb: vi.fn() }));

test('cadastra uma oportunidade e filtra clientes e emprego', async () => {
  const entries: unknown[] = [];
  const select = vi.fn(async () => [...entries]);
  const execute = vi.fn(async (_sql: string, values: unknown[]) => {
    const [title, kind, status, next_action, follow_up_on, notes, id] = values;
    entries.push({ title, kind, status, next_action, follow_up_on, notes, id });
    return { rowsAffected: 1 };
  });
  vi.mocked(getDb).mockResolvedValue({ execute, select } as unknown as Database);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><OpportunitiesBlock /></QueryClientProvider>);

  await screen.findByText('Nenhuma oportunidade cadastrada.');
  fireEvent.click(screen.getByRole('button', { name: 'Nova oportunidade' }));
  const dialog = screen.getByRole('dialog');
  fireEvent.change(within(dialog).getByLabelText('Nome'), { target: { value: 'Entrevista' } });
  fireEvent.change(within(dialog).getByLabelText('Tipo'), { target: { value: 'job' } });
  fireEvent.change(within(dialog).getByLabelText('Próximo passo'), { target: { value: 'Ensaiar respostas' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));

  expect(await screen.findByText('Ensaiar respostas')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Clientes / Freela' }));
  expect(screen.queryByText('Entrevista')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Emprego' }));
  expect(screen.getByText('Entrevista')).toBeTruthy();
  expect(execute).toHaveBeenCalledOnce();
});
