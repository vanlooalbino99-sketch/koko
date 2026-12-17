'use client';

import { Button } from '@/components/ui/button';

// Bouton d'envoi qui demande confirmation avant une action destructive.
export function ConfirmButton({
  message,
  children,
  variant = 'destructive',
}: {
  message: string;
  children: React.ReactNode;
  variant?: 'destructive' | 'outline';
}) {
  return (
    <Button
      type="submit"
      variant={variant}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </Button>
  );
}
