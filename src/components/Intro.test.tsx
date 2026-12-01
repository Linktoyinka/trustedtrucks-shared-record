import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Intro } from './Intro';

describe('Intro', () => {
  it('says what this is in plain words before any jargon', () => {
    render(<Intro />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'One shipment, five companies.',
    );
    expect(
      screen.getByText(/Each sees only what it needs\. Move the shipment forward/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/PT-\d/)).not.toBeInTheDocument();
  });

  it('names the route and the five companies on the shipment', () => {
    render(<Intro />);
    expect(screen.getByText('Rotterdam')).toBeInTheDocument();
    expect(screen.getByText('694 km by road')).toBeInTheDocument();
    expect(
      screen.getByText(/Oostkade Trading B\.V\., .*Kessler Zolldienst GmbH\./),
    ).toBeInTheDocument();
  });
});
