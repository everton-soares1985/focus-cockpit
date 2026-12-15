import { expect, test } from 'vitest';
import { describeJournalEntry, findJournalExcerpt, journalSearchPattern } from './journalHistoryText';

test('ignora cabeçalhos genéricos e mostra a primeira linha útil existente', () => {
  expect(describeJournalEntry('Hoje:', '\n## Tarefas:\n- [ ] **Revisar** o portfólio.')).toEqual({
    title: 'Anotação do dia',
    excerpt: 'Revisar o portfólio.',
  });
});

test('busca pontuação literalmente e destaca o trecho sem cortar a correspondência', () => {
  const pattern = journalSearchPattern('C++ (GUI)')!;
  expect(findJournalExcerpt('', 'Não é C.\nUso c++ (gui) no projeto.', pattern)).toEqual({
    before: 'Uso ',
    match: 'c++ (gui)',
    after: ' no projeto.',
  });
  expect(findJournalExcerpt('', 'Uso C no projeto.', pattern)).toBeNull();
});
