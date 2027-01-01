import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useState, type ReactNode } from "react";
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const [trigger] = useState(() => document.activeElement);
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          onCloseAutoFocus={(ev) => {
            if (
              trigger instanceof HTMLElement &&
              trigger.isConnected &&
              !document.querySelector('[role="dialog"][data-state="open"]')
            ) {
              ev.preventDefault();
              trigger.focus({ preventScroll: true });
            }
          }}
          aria-describedby={undefined}
          className="modal"
        >
          <div className="line">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close aria-label="Close">
              <X />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
