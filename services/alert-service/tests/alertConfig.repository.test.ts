import { parsePgTextArray } from '../src/infra/alertConfig.repository';

describe('parsePgTextArray', () => {
  it('parses Postgres enum array text', () => {
    expect(parsePgTextArray('{HIGH,CRITICAL}')).toEqual(['HIGH', 'CRITICAL']);
  });

  it('parses empty Postgres array text', () => {
    expect(parsePgTextArray('{}')).toEqual([]);
  });

  it('keeps already parsed arrays', () => {
    expect(parsePgTextArray(['orders-stream', 'payments-cdc'])).toEqual([
      'orders-stream',
      'payments-cdc',
    ]);
  });

  it('handles quoted values and returns empty for null', () => {
    expect(parsePgTextArray('{"orders-stream","payments,cdc"}')).toEqual([
      'orders-stream',
      'payments,cdc',
    ]);
    expect(parsePgTextArray(null)).toEqual([]);
  });
});
