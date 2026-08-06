"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, Loader2, Lock, LockOpen } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

/**
 * Adds, changes or removes a tournament's password. The current password is
 * already known here (it is what unlocked the page), so only the new one is
 * asked for.
 */
export function LockDialog({
  open,
  isProtected,
  onCancel,
  onSave,
}: {
  open: boolean;
  isProtected: boolean;
  onCancel: () => void;
  onSave: (next: string | null) => Promise<void>;
}) {
  const [value, setValue] = useState("");
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setValue("");
      setReveal(false);
      setBusy(null);
      setError(null);
    }
  }, [open]);

  if (!open) return null;

  async function run(next: string | null, mode: "save" | "remove") {
    setBusy(mode);
    setError(null);
    try {
      await onSave(next);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onCancel()}>
      <DialogContent
        title={isProtected ? "Password" : "Protect this tournament"}
        description={
          isProtected
            ? "Change the password, or remove it to reopen the tournament."
            : "Anyone with the link can open and edit it until you set one."
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (value.trim()) void run(value, "save");
          }}
        >
          <Label htmlFor="new-password" className="mb-2 block">
            {isProtected ? "New password" : "Password"}
          </Label>
          <div className="relative">
            <Input
              id="new-password"
              type={reveal ? "text" : "password"}
              value={value}
              autoFocus
              autoComplete="new-password"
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

          <p className="mt-2.5 text-xs leading-relaxed text-gold-400">
            There is no recovery — if the password is lost, so is the tournament.
          </p>

          {error ? (
            <p role="alert" className="mt-3 text-sm text-red-300">
              {error}
            </p>
          ) : null}

          <div className="mt-6 space-y-2">
            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={busy !== null || value.trim().length === 0}
            >
              {busy === "save" ? <Loader2 className="animate-spin" /> : <Lock />}
              {isProtected ? "Change password" : "Lock tournament"}
            </Button>

            {isProtected ? (
              <Button
                type="button"
                variant="danger"
                size="lg"
                className="w-full"
                disabled={busy !== null}
                onClick={() => run(null, "remove")}
              >
                {busy === "remove" ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <LockOpen />
                )}
                Remove password
              </Button>
            ) : null}

            <Button
              type="button"
              variant="ghost"
              size="lg"
              className="w-full"
              onClick={onCancel}
              disabled={busy !== null}
            >
              Cancel
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
