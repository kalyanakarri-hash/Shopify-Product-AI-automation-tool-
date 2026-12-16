import { useEffect, useState } from 'react';
import { Toast, ToastRegion, ToastTitle, createToaster } from '@ui-sdk/react/toast';

export default function Notifications({
  notice,
}: {
  notice: { type: 'success' | 'error'; text: string };
}) {
  const [toast] = useState(() => createToaster());
  useEffect(() => {
    toast[notice.type](notice.text, { duration: 5000 });
    return () => {
      toast.dismiss();
    };
  }, [toast, notice]);
  return (
    <ToastRegion toaster={toast}>
      {() => (
        <Toast>
          <ToastTitle />
        </Toast>
      )}
    </ToastRegion>
  );
}
