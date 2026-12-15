const previewLength = 155;
const genericHeading = /^(?:hoje|tarefas|anotações|notas|diário|resumo)\s*:?$/iu;

function cleanLine(line: string) {
  return line.trim()
    .replace(/^(?:(?:#{1,6}|>|[-+*]|\d+[.)]|\[[ xX]\])\s+)+/, '')
    .replace(/\*\*([^*]+)\*\*|__([^_]+)__|`([^`]+)`/g, (_, bold, underscored, code) => bold ?? underscored ?? code)
    .trim();
}

function clip(text: string, limit: number) {
  return text.length <= limit ? text : `${text.slice(0, limit).trimEnd()}…`;
}

export function describeJournalEntry(summary: string, markdown: string) {
  const lines = markdown.split(/\r?\n/).map(cleanLine).filter(Boolean);
  const usefulLines = lines.filter((line) => !genericHeading.test(line));
  const heading = cleanLine(summary);
  return {
    title: heading && !genericHeading.test(heading) ? heading : 'Anotação do dia',
    excerpt: clip(usefulLines[0] ?? lines[0] ?? '', previewLength),
  };
}

export function journalSearchPattern(term: string) {
  const needle = term.trim();
  return needle ? new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'iu') : null;
}

export function findJournalExcerpt(summary: string, markdown: string, pattern: RegExp) {
  // Search the Markdown itself so text not shown in the short preview can still be found.
  for (const value of [summary, markdown]) {
    const match = pattern.exec(value);
    if (!match) continue;
    const lineStart = value.lastIndexOf('\n', match.index - 1) + 1;
    const lineEnd = value.indexOf('\n', match.index + match[0].length);
    const start = Math.max(lineStart, match.index - 52);
    const end = Math.min(lineEnd < 0 ? value.length : lineEnd, match.index + match[0].length + 88);
    return {
      before: (start > lineStart ? '…' : '') + value.slice(start, match.index),
      match: match[0],
      after: value.slice(match.index + match[0].length, end)
        + (end < (lineEnd < 0 ? value.length : lineEnd) ? '…' : ''),
    };
  }
  return null;
}
