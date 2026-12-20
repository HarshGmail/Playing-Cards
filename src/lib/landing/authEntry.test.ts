import { describe, it, expect } from 'vitest';
import { initialAuthTab, safeRedirect } from './authEntry';

describe('safeRedirect', () => {
  it('keeps same-origin relative paths', () => {
    expect(safeRedirect('/join/ABC123')).toBe('/join/ABC123');
  });

  it('falls back to the dashboard for missing, external or protocol-relative targets', () => {
    expect(safeRedirect(null)).toBe('/dashboard');
    expect(safeRedirect(undefined)).toBe('/dashboard');
    expect(safeRedirect('https://evil.example')).toBe('/dashboard');
    expect(safeRedirect('//evil.example')).toBe('/dashboard');
  });
});

describe('initialAuthTab', () => {
  it('opens the sign-up tab only for tab=signup', () => {
    expect(initialAuthTab('signup')).toBe('signup');
    expect(initialAuthTab('login')).toBe('login');
    expect(initialAuthTab(undefined)).toBe('login');
    expect(initialAuthTab('anything')).toBe('login');
  });
});
