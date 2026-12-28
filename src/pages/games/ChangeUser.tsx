import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { t, useLang } from '@/i18n';

import { UserForm } from './UserForm';

export function ChangeUser({ username }: { username: string }) {
  useLang();
  const [open, setOpen] = useState(false);
  const title = t('Trocar usuário', 'Switch user');
  return (
    <>
      <Button variant="ghost" className="-mx-2" aria-label={title} onClick={() => setOpen(true)}>
        {t('Trocar', 'Switch')}
      </Button>
      <Dialog open={open} title={title} onClose={() => setOpen(false)}>
        <UserForm username={username} onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}
