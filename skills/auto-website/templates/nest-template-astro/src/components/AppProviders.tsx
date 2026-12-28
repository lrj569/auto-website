import type { ReactNode } from 'react';
import { ToastProvider } from '@/components/ui/toast-provider';
import { UserProvider } from '@/lib/providers';

export default function AppProviders({
  children,
  driveUserState = false,
}: {
  children: ReactNode;
  driveUserState?: boolean;
}) {
  return (
    <ToastProvider>
      {driveUserState ? <UserProvider>{children}</UserProvider> : children}
    </ToastProvider>
  );
}
