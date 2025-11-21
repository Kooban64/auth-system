'use client';

import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@radix-ui/themes';

export default function WorkflowsPage() {
  return (
    <MainLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">Workflows</h1>
            <p className="text-gray-600 dark:text-gray-400">
              Monitor and manage workflows
            </p>
          </div>
          <Button size="3">Create Workflow</Button>
        </div>

        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
          <p>Workflow monitoring interface will be implemented here.</p>
        </div>
      </div>
    </MainLayout>
  );
}