"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

export function PasswordDialog({
  open,
  title,
  description,
  confirmLabel,
  danger = false,
  onCancel,
  onSubmit,
}: {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel: string;
  danger?: boolean;
  onCancel: () => void;
  /** Reject with an Error to surface a message and keep the dialog open. */
  onSubmit: (password: string) => Promise<void>;
}) {
  const [value, setValue] = useState("");
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setValue("");
      setReveal(false);
      setBusy(false);
      setError(null);
    }
  }, [open]);

  if (!open) return null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(value);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onCancel()}>
      <DialogContent title={title} description={description}>
        <form onSubmit={submit}>
          <Label htmlFor="tournament-password" className="mb-2 block">
            Password
          </Label>
          <div className="relative">
            <Input
              id="tournament-password"
              type={reveal ? "text" : "password"}
              value={value}
              autoFocus
              autoComplete="off"
              onChange={(e) => setValue(e.target.value)}
              className="pr-12"
            />
            <button
              type="button"
              onClick={() => setReveal((r) => !r)}
              aria-label={reveal ? "Hide password" : "Show password"}
              className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-faint-ink transition-colors hover:text-chalk"
            >
              {reveal ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>

          {error ? (
            <p role="alert" className="mt-3 text-sm text-red-300">
              {error}
            </p>
          ) : null}

          <div className="mt-6 flex gap-2">
            <Button type="button" variant="outline" size="lg" onClick={onCancel}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="lg"
              variant={danger ? "danger" : "primary"}
              className="flex-1"
              disabled={busy || value.length === 0}
            >
              {busy ? <Loader2 className="animate-spin" /> : null}
              {confirmLabel}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
