'use client';

import { MainLayout } from '@/components/layout/MainLayout';
import { Table } from '@radix-ui/themes';

export default function DevicesPage() {
  return (
    <MainLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Device Inventory</h1>
          <p className="text-gray-600 dark:text-gray-400">
            Manage device fingerprints and trust levels
          </p>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg shadow">
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.ColumnHeaderCell>User</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Device ID</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Trust Level</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Last Seen</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Actions</Table.ColumnHeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              <Table.Row>
                <Table.Cell>user@example.com</Table.Cell>
                <Table.Cell>abc123...</Table.Cell>
                <Table.Cell>High</Table.Cell>
                <Table.Cell>2025-01-15 10:30:00</Table.Cell>
                <Table.Cell>Revoke</Table.Cell>
              </Table.Row>
            </Table.Body>
          </Table.Root>
        </div>
      </div>
    </MainLayout>
  );
}