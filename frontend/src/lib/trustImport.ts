// Records can contain commas, doubled quotes and embedded line breaks.
export function csvRows(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let closed = false;
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i] ?? '\n';
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (ch === ',' || ch === '\n') {
      row.push(field.trim());
      field = '';
      closed = false;
      if (ch === '\n') {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else if (closed) {
      if (ch.trim()) throw new Error('Unexpected text after a quoted CSV field.');
    } else if (ch === '"' && !field.trim()) {
      quoted = true;
    } else {
      field += ch;
    }
  }
  if (quoted) throw new Error('Unclosed quote in CSV file.');
  return rows;
}

export function knowledgeEntries(input: string) {
  const [headers, ...rows] = csvRows(input);
  if (!headers || !['category', 'title', 'answer'].every((key) => headers.includes(key)))
    throw new Error('CSV must include category, title and answer columns.');
  if (new Set(headers).size !== headers.length) throw new Error('Duplicate CSV column names.');
  if (!rows.length || rows.length > 500) throw new Error('Upload between 1 and 500 entries.');
  return rows.map((row, index) => {
    const read = (key: string) => row[headers.indexOf(key)] || '';
    const title = read('title');
    const category = read('category').toLowerCase();
    const answer = read('answer');
    const status = read('status').toLowerCase() || 'draft';
    const visibility = read('isPublic').toLowerCase();
    if (
      row.length > headers.length ||
      !title ||
      !answer ||
      !['security', 'privacy', 'compliance', 'technical', 'operational'].includes(category) ||
      !['draft', 'approved', 'archived'].includes(status) ||
      !['', 'true', 'false', '1', '0'].includes(visibility)
    ) {
      throw new Error(`Check the columns and values in entry ${index + 1}.`);
    }
    return {
      category,
      title,
      answer,
      status,
      question: read('question') || undefined,
      framework: read('framework') || undefined,
      tags: read('tags')
        .split(';')
        .map((tag) => tag.trim())
        .filter(Boolean),
      isPublic: visibility === 'true' || visibility === '1',
    };
  });
}

function questionColumn(rows: string[][]) {
  const header =
    rows[0]?.findIndex((value) => /^(?:questions?|question[ _]?text)$/i.test(value.trim())) ?? -1;
  const data = header < 0 ? rows : rows.slice(1);
  return data.map((row) => row[Math.max(0, header)]?.trim()).filter(Boolean);
}

export async function readQuestions(
  file: Pick<File, 'name' | 'text' | 'arrayBuffer'>
): Promise<string[]> {
  const extension = file.name.split('.').pop()?.toLowerCase();
  let questions: string[];
  if (extension === 'xlsx') {
    const { default: readWorkbook } = await import('read-excel-file/universal-single-thread');
    const sheets = await readWorkbook(new Uint8Array(await file.arrayBuffer())).catch(() => {
      throw new Error('Could not read this workbook. Choose a valid XLSX file.');
    });
    questions = sheets.flatMap(({ data }) =>
      questionColumn(
        data
          .map((row) => Array.from(row, (cell) => String(cell ?? '').trim()))
          .filter((row) => row.some(Boolean))
      )
    );
  } else if (extension === 'docx') {
    const { extractRawText } = await import('mammoth');
    const { value } = await extractRawText({ arrayBuffer: await file.arrayBuffer() }).catch(() => {
      throw new Error('Could not read this document. Choose a valid DOCX file.');
    });
    questions = value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  } else if (extension === 'csv' || extension === 'txt') {
    const text = await file.text();
    if (text.includes('\0')) throw new Error('Use a UTF-8 text or CSV file.');
    questions =
      extension === 'csv'
        ? questionColumn(csvRows(text))
        : text
            .split(/\r\n?|\n/)
            .map((line) => line.trim())
            .filter(Boolean);
  } else {
    throw new Error('Choose a CSV, XLSX, DOCX or TXT file.');
  }
  if (!questions.length) throw new Error('The file contains no questions.');
  return questions;
}
