import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { RoleSwitcher } from './RoleSwitcher';

describe('RoleSwitcher', () => {
  it('offers the five acting capacities as one radio group', () => {
    render(<RoleSwitcher role="shipper" onChange={() => {}} visibleSummary="21 of 23" />);
    const group = screen.getByRole('group', { name: 'Acting as' });
    expect(group).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(5);
    expect(screen.getByRole('radio', { name: /Shipper/ })).toBeChecked();
  });

  it('shows tier, person, purpose and scope of the active capacity', () => {
    render(<RoleSwitcher role="factor" onChange={() => {}} visibleSummary="0 of 23" />);
    expect(screen.getByText('PT-3', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByText('Assigned service scope')).toBeInTheDocument();
    expect(screen.getByText('Selin Aydın')).toBeInTheDocument();
    expect(screen.getByText(/Assess and finance the freight receivable/)).toBeInTheDocument();
    expect(screen.getByText('31 Jan 2027')).toBeInTheDocument();
  });

  it('reports the chosen capacity by keyboard and by pointer', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<RoleSwitcher role="shipper" onChange={onChange} visibleSummary="" />);

    await user.click(screen.getByRole('radio', { name: /Customs broker/ }));
    expect(onChange).toHaveBeenLastCalledWith('customs');

    screen.getByRole('radio', { name: /Shipper/ }).focus();
    await user.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenLastCalledWith('dispatcher');
  });
});
