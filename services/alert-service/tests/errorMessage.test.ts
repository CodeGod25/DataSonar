import { errorMessage } from '../src/utils/errorMessage';

describe('errorMessage', () => {
  it('uses a normal error message', () => {
    expect(errorMessage(new Error('Request failed with status code 500'))).toBe(
      'Request failed with status code 500'
    );
  });

  it('uses the code when the message is empty', () => {
    const error = Object.assign(new Error(''), { code: 'ETIMEDOUT' });
    expect(errorMessage(error)).toBe('Delivery failed (ETIMEDOUT)');
  });

  it('uses a string error', () => {
    expect(errorMessage('  boom  ')).toBe('boom');
  });

  it('falls back on unknown input', () => {
    expect(errorMessage(undefined)).toBe('Delivery failed');
    expect(errorMessage(null, 'Resend failed')).toBe('Resend failed');
  });
});
