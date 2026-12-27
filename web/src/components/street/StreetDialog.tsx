"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Search, X } from "lucide-react";
import { useState } from "react";
import { StreetSearch } from "@/components/street/StreetSearch";
import { useI18n } from "@/i18n/useI18n";

/** Phones: a button that opens the search over the whole screen, so that the keyboard leaves room for the results. */
export function StreetDialog({ className, onChosen }: { className: string; onChosen: () => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger aria-label={t.street.find} title={t.street.find} className={className}>
        <Search aria-hidden className="size-4" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Content aria-describedby={undefined} className="fixed inset-0 z-50 flex flex-col bg-panel pt-[env(safe-area-inset-top)] outline-none">
          <div className="flex shrink-0 items-center py-1 pl-5 pr-1">
            <Dialog.Title className="flex-1 text-base font-semibold text-ink">{t.street.find}</Dialog.Title>
            <Dialog.Close aria-label={t.close} className="grid size-11 place-items-center rounded-lg text-muted hover:bg-raised hover:text-ink">
              <X aria-hidden className="size-5" />
            </Dialog.Close>
          </div>
          <StreetSearch
            floating={false}
            onChosen={() => {
              setOpen(false);
              onChosen();
            }}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
