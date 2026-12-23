export type CsvSchemaType = 'integer' | 'float' | 'boolean' | 'string';

export interface ParsedCsv {
  headers: string[];
  rows: string[][];
  delimiter: string;
}

export interface CsvPayload {
  sourceId: string;
  sourceName: string;
  sourceType: 'file';
  eventType: 'snapshot';
  timestamp: string;
  data: {
    schema: Record<string, CsvSchemaType>;
    records: Array<Record<string, unknown>>;
    recordCount: number;
  };
}

export const MAX_CSV_BYTES = 5 * 1024 * 1024;
export const MAX_CSV_ROWS = 5000;

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const candidates = [',', ';', '\t', '|'];
  let best = ',';
  let bestCount = 0;
  for (const candidate of candidates) {
    let count = 0;
    let inQuotes = false;
    for (const char of firstLine) {
      if (char === '"') inQuotes = !inQuotes;
      else if (char === candidate && !inQuotes) count += 1;
    }
    if (count > bestCount) {
      best = candidate;
      bestCount = count;
    }
  }
  return best;
}

export function parseCsv(input: string): ParsedCsv {
  const text = input.replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(text);

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const pushField = () => {
    row.push(field.trim());
    field = '';
  };
  const pushRow = () => {
    pushField();
    if (row.some((cell) => cell !== '')) rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      pushField();
    } else if (char === '\n') {
      pushRow();
    } else if (char === '\r') {
      if (text[i + 1] === '\n') i += 1;
      pushRow();
    } else {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) pushRow();

  if (rows.length === 0) {
    return { headers: [], rows: [], delimiter };
  }

  const rawHeaders = rows[0];
  const seen = new Map<string, number>();
  const headers = rawHeaders.map((raw, index) => {
    const base = raw || `column_${index + 1}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });

  const body = rows.slice(1).map((cells) => {
    const normalized = headers.map((_, index) => cells[index] ?? '');
    return normalized;
  });

  return { headers, rows: body, delimiter };
}

const integerPattern = /^-?\d+$/;
const numberPattern = /^-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

export function inferSchema(headers: string[], rows: string[][]): Record<string, CsvSchemaType> {
  const schema: Record<string, CsvSchemaType> = {};

  headers.forEach((header, columnIndex) => {
    let total = 0;
    let integerCount = 0;
    let floatCount = 0;
    let booleanCount = 0;

    for (const row of rows) {
      const raw = row[columnIndex] ?? '';
      if (raw === '') continue;
      total += 1;
      const lower = raw.toLowerCase();
      if (lower === 'true' || lower === 'false') booleanCount += 1;
      else if (integerPattern.test(raw)) integerCount += 1;
      else if (numberPattern.test(raw)) floatCount += 1;
    }

    const numericCount = integerCount + floatCount;
    if (total === 0) schema[header] = 'string';
    else if (booleanCount > total / 2) schema[header] = 'boolean';
    else if (numericCount > total / 2) {
      schema[header] = floatCount === 0 ? 'integer' : 'float';
    } else schema[header] = 'string';
  });

  return schema;
}

function coerceValue(raw: string, type: CsvSchemaType): unknown {
  if (raw === '') return null;
  if (type === 'boolean') {
    const lower = raw.toLowerCase();
    if (lower === 'true') return true;
    if (lower === 'false') return false;
    return raw;
  }
  if (type === 'integer') {
    if (!integerPattern.test(raw)) return raw;
    const value = Number(raw);
    return Number.isSafeInteger(value) ? value : raw;
  }
  if (type === 'float') {
    if (!numberPattern.test(raw)) return raw;
    const value = Number(raw);
    return Number.isFinite(value) ? value : raw;
  }
  return raw;
}

function csvCell(value: string | number | boolean | null | undefined): string {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/** Download rows as a CSV file in the browser. */
export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): void {
  if (typeof window === 'undefined') return;
  const lines = [headers, ...rows].map((row) => row.map(csvCell).join(','));
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function buildPayload(csv: ParsedCsv, sourceId: string, sourceName: string): CsvPayload {
  const schema = inferSchema(csv.headers, csv.rows);
  const records = csv.rows.map((row) => {
    const record: Record<string, unknown> = {};
    csv.headers.forEach((header, index) => {
      record[header] = coerceValue(row[index] ?? '', schema[header]);
    });
    return record;
  });

  return {
    sourceId,
    sourceName,
    sourceType: 'file',
    eventType: 'snapshot',
    timestamp: new Date().toISOString(),
    data: {
      schema,
      records,
      recordCount: records.length,
    },
  };
}
