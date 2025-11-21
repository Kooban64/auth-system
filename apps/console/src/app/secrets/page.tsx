'use client';

import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@radix-ui/themes';

export default function SecretsPage() {
  return (
    <MainLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">Secrets</h1>
            <p className="text-gray-600 dark:text-gray-400">
              Manage secrets and configurations
            </p>
          </div>
          <Button size="3">Add Secret</Button>
        </div>

        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
          <p>Secrets management interface will be implemented here. Note: Raw secrets are never displayed.</p>
        </div>
      </div>
    </MainLayout>
  );
}