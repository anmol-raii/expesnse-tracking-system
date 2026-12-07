import { RawExpenseRow } from './types';

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  const normalized = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  for (const candidate of candidates) {
    const idx = normalized.indexOf(candidate);
    if (idx !== -1) return idx;
  }
  for (const candidate of candidates) {
    const idx = normalized.findIndex((h) => h.includes(candidate));
    if (idx !== -1) return idx;
  }
  return -1;
}

export interface CsvParseResult {
  rows: RawExpenseRow[];
  detectedColumns: {
    date: string | null;
    amount: string | null;
    category: string | null;
    description: string | null;
    paymentMode: string | null;
  };
  error: string | null;
}

export function parseExpenseCsv(csvText: string): CsvParseResult {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);

  if (lines.length < 2) {
    return {
      rows: [],
      detectedColumns: { date: null, amount: null, category: null, description: null, paymentMode: null },
      error: 'CSV file must contain a header row and at least one transaction row.',
    };
  }

  const headers = splitCsvLine(lines[0]);
  const dateIdx = findColumnIndex(headers, ['date', 'transactiondate', 'txdate', 'timestamp', 'day']);
  const amountIdx = findColumnIndex(headers, ['amount', 'cost', 'price', 'expense', 'value', 'total', 'debit']);
  const catIdx = findColumnIndex(headers, ['category', 'type', 'expensecategory', 'group', 'label']);
  const descIdx = findColumnIndex(headers, ['description', 'note', 'notes', 'memo', 'details', 'item', 'subcategory']);
  const modeIdx = findColumnIndex(headers, ['paymentmode', 'paymentmethod', 'mode', 'account', 'payment']);

  if (dateIdx === -1 || amountIdx === -1 || catIdx === -1) {
    return {
      rows: [],
      detectedColumns: {
        date: dateIdx >= 0 ? headers[dateIdx] : null,
        amount: amountIdx >= 0 ? headers[amountIdx] : null,
        category: catIdx >= 0 ? headers[catIdx] : null,
        description: descIdx >= 0 ? headers[descIdx] : null,
        paymentMode: modeIdx >= 0 ? headers[modeIdx] : null,
      },
      error: 'Required columns missing. Ensure the CSV includes date, amount, and category columns.',
    };
  }

  const rows: RawExpenseRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    if (cols.length === 1 && cols[0] === '') continue;

    rows.push({
      rowIndex: i,
      date: cols[dateIdx] ?? '',
      amount: cols[amountIdx] ?? '',
      category: cols[catIdx] ?? '',
      description: descIdx >= 0 ? cols[descIdx] ?? '' : '',
      paymentMode: modeIdx >= 0 ? cols[modeIdx] ?? 'Cash' : 'Unspecified',
    });
  }

  return {
    rows,
    detectedColumns: {
      date: headers[dateIdx],
      amount: headers[amountIdx],
      category: headers[catIdx],
      description: descIdx >= 0 ? headers[descIdx] : null,
      paymentMode: modeIdx >= 0 ? headers[modeIdx] : null,
    },
    error: null,
  };
}
