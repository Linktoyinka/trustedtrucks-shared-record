import { describe, expect, it } from 'vitest';
import { addMinutes, formatDate, formatShort, formatStamp, later } from './time';

describe('scenario clock', () => {
  it('formats in CET regardless of the input offset', () => {
    expect(formatStamp('2026-12-02T05:52:00Z')).toBe('2 Dec 2026, 06:52 CET');
    expect(formatStamp('2026-12-02T06:52:00+01:00')).toBe('2 Dec 2026, 06:52 CET');
  });

  it('adds minutes across midnight and keeps the +01:00 offset', () => {
    expect(addMinutes('2026-12-02T23:40:00+01:00', 45)).toBe('2026-12-03T00:25:00+01:00');
  });

  it('formats a short stamp for dense lists', () => {
    expect(formatShort('2026-11-30T14:12:00+01:00')).toBe('30 Nov, 14:12');
  });

  it('rejects an invalid timestamp', () => {
    expect(() => formatStamp('not a date')).toThrow('Invalid timestamp');
  });
});

describe('date helpers', () => {
  it('formats a date without the time', () => {
    expect(formatDate('2026-12-02T23:30:00Z')).toBe('3 Dec 2026');
  });

  it('picks the later of two timestamps', () => {
    expect(later('2026-12-02T16:05:00+01:00', '2026-12-02T15:00:00Z')).toBe(
      '2026-12-02T16:05:00+01:00',
    );
    expect(later('2026-12-02T14:00:00+01:00', '2026-12-02T15:00:00+01:00')).toBe(
      '2026-12-02T15:00:00+01:00',
    );
  });
});
