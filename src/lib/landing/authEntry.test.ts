import { describe, it, expect } from 'vitest';
import { initialAuthTab, initialCardFace, safeRedirect } from './authEntry';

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

describe('initialCardFace', () => {
  it('shows the front of the card when no tab is requested', () => {
    expect(initialCardFace(undefined)).toBe('front');
    expect(initialCardFace(null)).toBe('front');
    expect(initialCardFace('')).toBe('front');
  });

  it('opens the form matching the tab parameter already flipped', () => {
    expect(initialCardFace('signup')).toBe('signup');
    expect(initialCardFace('login')).toBe('login');
  });
});
