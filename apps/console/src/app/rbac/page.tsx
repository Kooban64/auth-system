'use client';

import { MainLayout } from '@/components/layout/MainLayout';
import { usePermission } from '@/hooks/usePermission';
import { Button, Table } from '@radix-ui/themes';

export default function RBACPage() {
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
            <h1 className="text-3xl font-bold">RBAC Management</h1>
            <p className="text-gray-600 dark:text-gray-400">
              Manage roles and permissions
            </p>
          </div>
          <Button size="3">Add Role</Button>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg shadow">
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.ColumnHeaderCell>Role</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Description</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Users</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Actions</Table.ColumnHeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              <Table.Row>
                <Table.Cell>admin</Table.Cell>
                <Table.Cell>Full system access</Table.Cell>
                <Table.Cell>3</Table.Cell>
                <Table.Cell>
                  <Button variant="ghost" size="1">Edit</Button>
                </Table.Cell>
              </Table.Row>
              <Table.Row>
                <Table.Cell>user</Table.Cell>
                <Table.Cell>Basic user access</Table.Cell>
                <Table.Cell>25</Table.Cell>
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