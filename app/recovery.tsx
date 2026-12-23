import { useState } from "react";
import { Download, KeyRound, LoaderCircle, Upload, Check } from "lucide-react";
import { pack, unpack } from "../lib/backup";
import type { Translate, Word } from "../lib/i18n";
async function request(body: object) {
  const r = await fetch("/api/recovery", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Orbit-Recovery": "1" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw Error("invalid");
  return r.json();
}
export function Recovery({
  t,
  token,
  storage,
}: {
  t: Translate;
  token: string;
  storage: string;
}) {
  const [restore, setRestore] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState<Word>();
  return (
    <details className="recovery">
      <summary>
        <KeyRound />
        {t("recovery")}
      </summary>
      <div className="pair">
        {([false, true] as const).map((choice) => (
          <button
            className={choice === restore ? "primary" : "secondary"}
            key={String(choice)}
            disabled={busy}
            onClick={() => {
              setRestore(choice);
              setMessage(undefined);
            }}
          >
            {choice ? <Upload /> : <Download />}
            {t(choice ? "restore" : "backup")}
          </button>
        ))}
      </div>
      <form
        key={String(restore)}
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            fields = new FormData(form),
            password = String(fields.get("password"));
          setMessage(undefined);
          setBusy(true);
          try {
            if (restore) {
              const file = fields.get("file") as File;
              if (!file || file.size > 2048) throw Error("file");
              const capsule = await unpack(
                new Uint8Array(await file.arrayBuffer()),
                password,
              );
              const result = await request({ action: "restore", capsule });
              sessionStorage.setItem(storage, result.token);
              if (result.expired) window.alert(t("invalidInvite"));
              window.location.reload();
            } else {
              if (password !== fields.get("confirm")) throw Error("password");
              const { capsule } = await request({ action: "backup", token });
              const url = URL.createObjectURL(
                new Blob([await pack(capsule, password)], {
                  type: "application/octet-stream",
                }),
              );
              const link = document.createElement("a");
              link.href = url;
              link.download =
                "OrbitClear-" +
                new Date().toISOString().slice(0, 10) +
                ".orbit";
              link.click();
              setTimeout(() => URL.revokeObjectURL(url), 30000);
              form.reset();
              setMessage("saved");
            }
          } catch {
            setMessage("backupError");
          } finally {
            setBusy(false);
          }
        }}
      >
        {restore && (
          <label>
            {t("backupFile")}
            <input type="file" name="file" accept=".orbit" required />
          </label>
        )}
        <label>
          {t("password")}
          <input
            type="password"
            autoComplete={restore ? "current-password" : "new-password"}
            minLength={12}
            maxLength={256}
            name="password"
            required
          />
        </label>
        {!restore && (
          <label>
            {t("confirmPassword")}
            <input
              type="password"
              autoComplete="new-password"
              name="confirm"
              minLength={12}
              maxLength={256}
              required
            />
          </label>
        )}
        {restore ? (
          <label className="consent">
            <input type="checkbox" required />
            {t("replace")}
          </label>
        ) : (
          <p>{t("keep")}</p>
        )}
        {message && <p role="status">{t(message)}</p>}
        <button className="primary" disabled={busy}>
          {busy ? <LoaderCircle className="spin" /> : <Check />}
          {t(restore ? "restore" : "saveBackup")}
        </button>
      </form>
    </details>
  );
}
