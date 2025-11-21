'use client';

import { useKeycloak } from '@/providers/KeycloakProvider';
import { MainLayout } from '@/components/layout/MainLayout';
import { Loading } from '@/components/ui/Loading';
import { Button } from '@radix-ui/themes';

export default function Home() {
  const { authenticated, login, loading } = useKeycloak();

  if (loading) {
    return <Loading text="Initializing authentication..." />;
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">Management Console</h1>
          <p className="text-gray-600 dark:text-gray-400 mb-8">
            Please log in to access the console.
          </p>
          <Button onClick={login} size="3">
            Login
          </Button>
        </div>
      </div>
    );
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Dashboard</h1>
          <p className="text-gray-600 dark:text-gray-400">
            Welcome to the Universal Auth System Management Console
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* Placeholder cards for dashboard */}
          <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
            <h3 className="text-lg font-semibold mb-2">Tenants</h3>
            <p className="text-2xl font-bold text-blue-600">12</p>
          </div>
          <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
            <h3 className="text-lg font-semibold mb-2">Active Workflows</h3>
            <p className="text-2xl font-bold text-green-600">8</p>
          </div>
          <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
            <h3 className="text-lg font-semibold mb-2">Devices</h3>
            <p className="text-2xl font-bold text-purple-600">156</p>
          </div>
          <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
            <h3 className="text-lg font-semibold mb-2">Audit Events</h3>
            <p className="text-2xl font-bold text-red-600">2,341</p>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
