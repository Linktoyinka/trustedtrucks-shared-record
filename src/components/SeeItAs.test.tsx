import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { RoleId } from '@/domain/roles';
import { SeeItAs } from './SeeItAs';

function setup(viewer: RoleId = 'shipper') {
  const onChange = vi.fn();
  render(
    <SeeItAs viewer={viewer} onChange={onChange} visible="21 of 23 fields visible." panelId="p" />,
  );
  return onChange;
}

describe('SeeItAs', () => {
  it('offers the five parties as tabs, one selected and in the tab order', () => {
    setup();
    const tabs = screen.getAllByRole('tab');
    expect(screen.getByRole('tablist', { name: 'See the record as' })).toBeInTheDocument();
    expect(tabs.map((t) => t.textContent)).toEqual([
      'ShipperPT-1 · Oostkade Trading',
      'Forwarder dispatcherPT-2 · Spreewerk Spedition',
      'Carrier driverPT-2 · Maasdelta Transport',
      'Factoring partnerPT-3 · Havelland Factoring',
      'Customs brokerPT-3 · Kessler Zolldienst',
    ]);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[0]).toHaveAttribute('tabindex', '0');
    expect(tabs[1]).toHaveAttribute('tabindex', '-1');
    expect(tabs[0]).toHaveAttribute('aria-controls', 'p');
  });

  it('says whose eyes the record is seen through, and that viewing does not act', () => {
    setup();
    expect(screen.getByText(/Viewing as the Shipper:/)).toHaveTextContent(
      'Viewing as the Shipper: 21 of 23 fields visible.',
    );
    expect(screen.getByText('Viewing does not change who takes the next step.')).toBeVisible();
  });

  it('keeps the profile compact: person, company, tier, purpose, scope and validity', () => {
    setup('factor');
    expect(
      screen.getByText(/Selin Aydın, Receivables analyst, Havelland Factoring GmbH/),
    ).toBeInTheDocument();
    expect(screen.getByText('PT-3 · Assigned service scope')).toBeInTheDocument();
    expect(screen.getByText(/Assess and finance the freight receivable/)).toBeInTheDocument();
    expect(screen.getByText('31 Jan 2027')).toBeInTheDocument();
    expect(screen.getByText('Purpose, scope and validity').closest('details')).not.toHaveAttribute(
      'open',
    );
  });

  it('switches by pointer, and by arrow keys, Home and End from the selected tab', async () => {
    const user = userEvent.setup();
    const onChange = setup();
    await user.click(screen.getByRole('tab', { name: /Customs broker/ }));
    expect(onChange).toHaveBeenLastCalledWith('customs');

    screen.getByRole('tab', { name: /Shipper/ }).focus();
    await user.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenLastCalledWith('dispatcher');
    expect(screen.getByRole('tab', { name: /Forwarder dispatcher/ })).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(onChange).toHaveBeenLastCalledWith('customs');
    await user.keyboard('{Home}');
    expect(onChange).toHaveBeenLastCalledWith('shipper');
    await user.keyboard('{End}');
    expect(onChange).toHaveBeenLastCalledWith('customs');
  });

  it('wraps from the last tab to the first and ignores other keys', async () => {
    const user = userEvent.setup();
    const onChange = setup('customs');
    screen.getByRole('tab', { name: /Customs broker/ }).focus();
    await user.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenLastCalledWith('shipper');
    await user.keyboard('a');
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
