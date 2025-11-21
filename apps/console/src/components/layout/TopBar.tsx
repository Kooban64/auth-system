'use client';

import { useKeycloak } from '@/providers/KeycloakProvider';
import { useRealtime } from '@/providers/RealtimeProvider';
import { Button } from '@radix-ui/themes';
import { Bell, Shield, LogOut, Wifi, WifiOff } from 'lucide-react';

export const TopBar = () => {
  const { user, logout, authenticated } = useKeycloak();
  const { isConnected } = useRealtime();

  const handleLogout = async () => {
    await logout();
  };

  return (
    <div className="flex h-16 items-center justify-between border-b bg-white px-4 dark:bg-gray-950">
      <div className="flex items-center space-x-4">
        <div className="text-sm font-medium">
          Realm: <span className="text-gray-600 dark:text-gray-400">master</span>
        </div>
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-2">
            <Shield className="h-4 w-4 text-green-500" />
            <span className="text-sm text-gray-600 dark:text-gray-400">
              Device Trust: High
            </span>
          </div>
          <div className="flex items-center space-x-2">
            {isConnected ? (
              <Wifi className="h-4 w-4 text-green-500" />
            ) : (
              <WifiOff className="h-4 w-4 text-red-500" />
            )}
            <span className="text-sm text-gray-600 dark:text-gray-400">
              {isConnected ? 'Connected' : 'Disconnected'}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center space-x-4">
        <Button variant="ghost" size="1">
          <Bell className="h-4 w-4" />
          <span className="sr-only">Notifications</span>
        </Button>

        {authenticated && user && (
          <div className="flex items-center space-x-2">
            <span className="text-sm text-gray-700 dark:text-gray-300">
              {user.name || user.preferred_username}
            </span>
            <Button variant="ghost" size="1" onClick={handleLogout}>
              <LogOut className="h-4 w-4" />
              <span className="sr-only">Logout</span>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};