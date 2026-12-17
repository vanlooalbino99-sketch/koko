import type { Viewport } from 'next';
import { redirect } from 'next/navigation';
import { AuthFrame } from '@/components/shell/auth-frame';
import { getAuth } from '@/lib/server/context';

export const viewport: Viewport = { themeColor: '#ffffff', colorScheme: 'light' };

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await getAuth()) redirect('/dashboard');
  return <AuthFrame>{children}</AuthFrame>;
}
