import type { ReactNode } from 'react';
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@ui-sdk/react/alert-dialog';

interface Props {
  title: string;
  message: string;
  confirm: string;
  onConfirm: () => void;
  children: ReactNode;
  label?: string;
  className?: string;
}

export default function ConfirmAction({
  title,
  message,
  confirm,
  onConfirm,
  children,
  label,
  className,
}: Props) {
  return (
    <AlertDialog
      onOpenChange={(open, details) => {
        if (!open && details.returnValue === 'confirm') onConfirm();
      }}
    >
      <AlertDialogTrigger aria-label={label} className={className}>
        {children}
      </AlertDialogTrigger>
      <AlertDialogBackdrop />
      <AlertDialogContent className="confirmation">
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription className="whitespace-pre-line">{message}</AlertDialogDescription>
        <div className="actions justify-end">
          <AlertDialogClose className="action">Cancel</AlertDialogClose>
          <AlertDialogClose value="confirm" className="action primary" data-agent-confirm={message}>
            {confirm}
          </AlertDialogClose>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
