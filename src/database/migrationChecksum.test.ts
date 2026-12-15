import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('preserva os bytes da migração distribuída com o Diário', () => {
  const sql = readFileSync('src-tauri/migrations/05_daily_journal.sql');
  const checksum = createHash('sha384').update(sql).digest('hex');
  expect(checksum).toBe('0109e6de5b1d8206234817330749eaf02807917f4b0373752cca259e730e6fa6b6d208f313e08f32e6b90191c8b75053');
});
