import { File } from 'node:buffer';
import { Workbook } from 'exceljs';
import { describe, expect, it } from 'vitest';
import { knowledgeEntries, readQuestions } from './trustImport';

describe('Trust file imports', () => {
  it('reads an actual Excel workbook and finds Question by column title', async () => {
    const workbook = new Workbook();
    workbook.addWorksheet('Sample').addRows([
      ['ID', 'Question', 'Answer'],
      [1, 'First?', ''],
      [2, 'Second, with "quotes"?', ''],
    ]);
    const file = new File([await workbook.xlsx.writeBuffer()], 'sample.XLSX');
    await expect(readQuestions(file)).resolves.toEqual(['First?', 'Second, with "quotes"?']);
  });

  it('preserves doubled quotes, commas, and line breaks in one question', async () => {
    const file = new File(
      ['\uFEFFQuestion,Group\r\n"Does ""A"",\r\nexist?",QA\r\nTwo?,QA'],
      'example.csv'
    );
    await expect(readQuestions(file)).resolves.toEqual(['Does "A",\nexist?', 'Two?']);
  });

  it('keeps a headerless first question containing the word question', async () => {
    const file = new File(['Is this a question?\nTwo?'], 'example.csv');
    await expect(readQuestions(file)).resolves.toEqual(['Is this a question?', 'Two?']);
  });

  it('imports non-empty text lines', async () => {
    await expect(readQuestions(new File([' One? \r\n\nTwo?'], 'sample.txt'))).resolves.toEqual([
      'One?',
      'Two?',
    ]);
  });

  it.each([
    ['sample.csv', 'Question\n'],
    ['sample.csv', '"Unclosed'],
    ['file.txt', ' \n'],
    ['file.pdf', '%PDF'],
  ])('rejects unusable uploads: %s', async (name, input) => {
    await expect(readQuestions(new File([input], name))).rejects.toThrow();
  });

  it('imports multiline knowledge answers as private drafts and validates all rows', () => {
    const csv = 'category,title,answer,tags\nprivacy,Example,"One, ""two""\nthree",one;two';
    expect(knowledgeEntries(csv)).toEqual([
      expect.objectContaining({
        title: 'Example',
        answer: 'One, "two"\nthree',
        tags: ['one', 'two'],
        status: 'draft',
        isPublic: false,
      }),
    ]);
    expect(() => knowledgeEntries(csv + '\nprivacy,Invalid, ')).toThrow('entry 2');
  });
});
