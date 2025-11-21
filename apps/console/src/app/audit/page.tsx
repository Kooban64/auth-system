'use client';

import { MainLayout } from '@/components/layout/MainLayout';
import { Table } from '@radix-ui/themes';

export default function AuditPage() {
  return (
    <MainLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Audit Trails</h1>
          <p className="text-gray-600 dark:text-gray-400">
            View system audit events
          </p>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg shadow">
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.ColumnHeaderCell>Timestamp</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>User</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Action</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Resource</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Status</Table.ColumnHeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              <Table.Row>
                <Table.Cell>2025-01-15 10:30:00</Table.Cell>
                <Table.Cell>admin@example.com</Table.Cell>
                <Table.Cell>LOGIN</Table.Cell>
                <Table.Cell>Console</Table.Cell>
                <Table.Cell>SUCCESS</Table.Cell>
              </Table.Row>
            </Table.Body>
          </Table.Root>
        </div>
      </div>
    </MainLayout>
  );
}