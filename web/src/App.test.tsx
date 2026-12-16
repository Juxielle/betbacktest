import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@/i18n';
import { App } from './App';

describe('App bootstrap', () => {
  it('renders centralized brand name and virtual simulation badge', () => {
    render(<App />);
    expect(screen.getByText('BETLAB')).toBeInTheDocument();
    expect(screen.getByText(/SIMULATION VIRTUELLE/i)).toBeInTheDocument();
  });
});
