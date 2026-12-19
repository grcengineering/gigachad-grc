import { describe, expect, it } from 'vitest';
import { dateInputValue, formatDateOnly } from './date';

describe('calendar fields', () => {
  it.each(['2028-02-29', '2028-02-29T00:00:00.000Z', new Date('2028-02-29')])(
    'keeps the display and editor on the same calendar day for %s',
    (input) => {
      expect(dateInputValue(input)).toBe('2028-02-29');
      expect(formatDateOnly(input, {}, 'en-US')).toBe('2/29/2028');
    }
  );

  it.each([null, undefined, '', 'bad date'])('leaves a missing date unset: %s', (input) => {
    expect(dateInputValue(input)).toBe('');
    expect(formatDateOnly(input)).toBe('—');
  });
});
