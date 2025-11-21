'use client';

import { MainLayout } from '@/components/layout/MainLayout';
import { Button, Card } from '@radix-ui/themes';

export default function MFAPage() {
  return (
    <MainLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">MFA Enrollment</h1>
          <p className="text-gray-600 dark:text-gray-400">
            Manage multi-factor authentication settings
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <Card>
            <div className="p-6">
              <h3 className="text-lg font-semibold mb-2">WebAuthn</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                Hardware security keys and biometrics
              </p>
              <Button size="2">Enroll</Button>
            </div>
          </Card>

          <Card>
            <div className="p-6">
              <h3 className="text-lg font-semibold mb-2">TOTP</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                Time-based one-time passwords
              </p>
              <Button size="2">Enroll</Button>
            </div>
          </Card>

          <Card>
            <div className="p-6">
              <h3 className="text-lg font-semibold mb-2">Email OTP</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                One-time passwords via email
              </p>
              <Button size="2">Enroll</Button>
            </div>
          </Card>
        </div>
      </div>
    </MainLayout>
  );
}