'use client';

import { MainLayout } from '@/components/layout/MainLayout';
import { usePermission } from '@/hooks/usePermission';
import { Button, Table } from '@radix-ui/themes';

export default function TenantsPage() {
  const { checkPermission } = usePermission();

  if (!checkPermission({ role: 'admin' })) {
    return (
      <MainLayout>
        <div className="text-center py-12">
          <h1 className="text-2xl font-bold mb-4">Access Denied</h1>
          <p className="text-gray-600 dark:text-gray-400">
            You don't have permission to access this page.
          </p>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">Tenants</h1>
            <p className="text-gray-600 dark:text-gray-400">
              Manage tenant organizations
            </p>
          </div>
          <Button size="3">Add Tenant</Button>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg shadow">
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.ColumnHeaderCell>Name</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Domain</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Status</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Actions</Table.ColumnHeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              <Table.Row>
                <Table.Cell>Acme Corp</Table.Cell>
                <Table.Cell>acme.com</Table.Cell>
                <Table.Cell>Active</Table.Cell>
                <Table.Cell>
                  <Button variant="ghost" size="1">Edit</Button>
                </Table.Cell>
              </Table.Row>
            </Table.Body>
          </Table.Root>
        </div>
      </div>
    </MainLayout>
  );
}