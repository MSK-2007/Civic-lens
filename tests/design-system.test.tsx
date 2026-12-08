// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  Dropdown,
  EmptyState,
  ErrorState,
  Header,
  Input,
  LoadingState,
  Select,
  Sidebar,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  Textarea,
} from '@civiclens/design-system';

describe('Design System Components', () => {
  it('renders form controls with accessible labels and error states', () => {
    render(
      <div>
        <Input label="Complaint Title" error="Title is required" />
        <Textarea label="Description" helperText="Include nearest landmark" />
        <Select
          label="Department"
          options={[
            { value: 'roads', label: 'Roads & Infrastructure' },
            { value: 'waste', label: 'Waste Management' },
          ]}
        />
      </div>,
    );

    const input = screen.getByLabelText('Complaint Title');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Title is required');
    expect(screen.getByLabelText('Description')).toBeInTheDocument();
    expect(screen.getByLabelText('Department')).toBeInTheDocument();
  });

  it('supports Button loading state, Badge variants, Card, and Table', () => {
    const onClick = vi.fn();
    render(
      <div>
        <Button isLoading onClick={onClick}>
          Submit
        </Button>
        <Badge variant="urgent">Critical</Badge>
        <Card>
          <CardHeader>
            <CardTitle>Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell>ROADS</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>,
    );

    const button = screen.getByRole('button', { name: /Submit/i });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Critical')).toBeInTheDocument();
    expect(screen.getByText('ROADS')).toBeInTheDocument();
  });

  it('handles Dialog, Dropdown, Tabs, Sidebar, Header, and status states interactively', () => {
    const onClose = vi.fn();
    const onAction = vi.fn();
    const onRetry = vi.fn();

    render(
      <div>
        <Header title="Command Center" subtitle="Phase 01" />
        <Sidebar
          brandTitle="CivicLens"
          sections={[
            {
              title: 'Portals',
              items: [{ label: 'Central Command', href: '/dashboard', active: true }],
            },
          ]}
        />
        <Tabs
          items={[
            { id: 'overview', label: 'Overview', content: <div>Overview Panel</div> },
            { id: 'sla', label: 'SLA', content: <div>SLA Panel</div> },
          ]}
        />
        <Dropdown
          triggerLabel="Actions"
          items={[{ id: 'export', label: 'Export CSV', onSelect: onAction }]}
        />
        <Dialog open onClose={onClose} title="Confirm Action">
          <p>Dialog Body</p>
        </Dialog>
        <LoadingState label="Fetching..." />
        <EmptyState title="No Issues" description="Zero records found" />
        <ErrorState message="Connection failed" onRetry={onRetry} />
      </div>,
    );

    expect(screen.getByText('Overview Panel')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'SLA' }));
    expect(screen.getByText('SLA Panel')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Actions/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Export CSV' }));
    expect(onAction).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toHaveTextContent('Fetching...');
    expect(screen.getByText('No Issues')).toBeInTheDocument();
  });
});
