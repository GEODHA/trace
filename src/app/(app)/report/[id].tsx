import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import type { FormDef } from '@shared/forms';
import { FormEditor, FormShell, Recorded, useFormMenu } from '@/gform';

/** A draft opened from the app: the same focused form view as a shared link. */
export default function FillReport() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const [sent, setSent] = useState<FormDef | null>(null);
  const menu = useFormMenu(sent ?? undefined);
  if (sent)
    return (
      <FormShell menu={menu}>
        <Recorded form={sent} onAnother={() => router.replace(`/f/${sent.slug}`)} />
      </FormShell>
    );
  return <FormEditor draftId={id} onSubmitted={setSent} onCleared={() => router.replace('/report')} />;
}
