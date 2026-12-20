import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CloudUpload,
  HardDrive,
  LogOut,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  clearDriveToken,
  signInForDrive,
  signOutDrive,
  subscribeDriveAuth,
} from '../lib/driveAuth';
import {
  createDriveBackup,
  deleteDriveBackup,
  downloadDriveBackup,
  DriveAuthError,
  listDriveBackups,
  overwriteDriveBackup,
  type DriveBackupFile,
} from '../lib/driveBackup';
import type { LocalStoreState } from '../lib/localStore';

interface DriveBackupModalProps {
  open: boolean;
  store: LocalStoreState;
  onClose: () => void;
  onRestoreState: (state: LocalStoreState, label: string) => void;
}

type PendingConfirm =
  | { type: 'restore'; file: DriveBackupFile }
  | { type: 'overwrite'; file: DriveBackupFile }
  | { type: 'delete'; file: DriveBackupFile };

function formatFileTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatBytes(size?: string): string {
  const bytes = Number(size);
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function DriveBackupModal({
  open,
  store,
  onClose,
  onRestoreState,
}: DriveBackupModalProps) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [signingIn, setSigningIn] = useState(false);

  const [files, setFiles] = useState<DriveBackupFile[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

  useEffect(() => {
    return subscribeDriveAuth((nextUser, nextToken) => {
      setUser(nextUser);
      setToken(nextToken);
      setCheckingAuth(false);
    });
  }, []);

  const handleAuthExpired = useCallback(() => {
    clearDriveToken();
    setToken(null);
    setFiles([]);
    setPendingConfirm(null);
    setErrorMsg('Session expired. Please sign in with Google again to access Drive.');
  }, []);

  const loadBackups = useCallback(
    async (accessToken: string) => {
      setLoadingFiles(true);
      setErrorMsg(null);
      try {
        const list = await listDriveBackups(accessToken);
        setFiles(list);
      } catch (err) {
        if (err instanceof DriveAuthError) {
          handleAuthExpired();
        } else {
          setErrorMsg(err instanceof Error ? err.message : 'Could not load Drive backups.');
        }
      } finally {
        setLoadingFiles(false);
      }
    },
    [handleAuthExpired]
  );

  useEffect(() => {
    if (open && token) {
      loadBackups(token);
    }
    if (!open) {
      setPendingConfirm(null);
      setStatusMsg(null);
    }
  }, [open, token, loadBackups]);

  if (!open) return null;

  async function handleConnect() {
    setSigningIn(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const result = await signInForDrive();
      setUser(result.user);
      setToken(result.accessToken);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      const msg = err instanceof Error ? err.message : String(err);
      const host = typeof window !== 'undefined' ? window.location.hostname : '';

      if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
        setErrorMsg(
          `This domain (${host}) is not added to Firebase Authorized domains yet. Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains, then try again.`
        );
      } else if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
        setErrorMsg('Sign-in was cancelled before finishing.');
      } else if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
        setErrorMsg('Popup blocked by browser. Please allow popups and try again.');
      } else if (code === 'auth/network-request-failed' || msg.includes('network-request-failed')) {
        setErrorMsg('Network error while connecting to Google. Check your internet and try again.');
      } else {
        setErrorMsg(
          `Could not connect to Google Drive${code ? ` (${code})` : ''}. Please try again.`
        );
      }
    } finally {
      setSigningIn(false);
    }
  }

  async function handleDisconnect() {
    await signOutDrive();
    setUser(null);
    setToken(null);
    setFiles([]);
    setPendingConfirm(null);
    setStatusMsg(null);
    setErrorMsg(null);
  }

  async function handleSaveNew() {
    if (!token) return;
    setBusyAction('create');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const created = await createDriveBackup(token, store);
      setFiles((prev) => [created, ...prev]);
      setStatusMsg(`Saved "${created.name}" to Google Drive.`);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        handleAuthExpired();
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Could not save backup.');
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleConfirmAction() {
    if (!token || !pendingConfirm) return;
    const action = pendingConfirm;
    setPendingConfirm(null);
    setBusyAction(`${action.type}:${action.file.id}`);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      if (action.type === 'restore') {
        const restored = await downloadDriveBackup(token, action.file.id);
        onRestoreState(restored, action.file.name);
        onClose();
        return;
      }

      if (action.type === 'overwrite') {
        const updated = await overwriteDriveBackup(token, action.file.id, store);
        setFiles((prev) =>
          prev
            .map((f) => (f.id === updated.id ? updated : f))
            .sort((a, b) => Date.parse(b.modifiedTime) - Date.parse(a.modifiedTime))
        );
        setStatusMsg(`Updated "${updated.name}" with current sheets.`);
        return;
      }

      if (action.type === 'delete') {
        await deleteDriveBackup(token, action.file.id);
        setFiles((prev) => prev.filter((f) => f.id !== action.file.id));
        setStatusMsg(`Deleted "${action.file.name}" from Google Drive.`);
      }
    } catch (err) {
      if (err instanceof DriveAuthError) {
        handleAuthExpired();
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Operation failed.');
      }
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drive-modal-title"
    >
      <div className="w-full max-w-xl bg-[#1a1624] border border-[#332b47] rounded-lg overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#332b47] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <HardDrive className="w-4 h-4 text-[#a78bfa] shrink-0" />
            <h2 id="drive-modal-title" className="text-base font-semibold text-[#ece8f5] truncate">
              Google Drive Backup
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Google Drive backup"
            className="p-1.5 rounded-md text-[#958bab] hover:text-[#ece8f5] hover:bg-[#2a2240] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto sheet-scroll space-y-4">
          {errorMsg && (
            <div className="border border-[#f87171]/40 bg-[#12101a] rounded-md px-3.5 py-2.5 text-xs text-[#f87171]">
              {errorMsg}
            </div>
          )}

          {statusMsg && (
            <div className="border border-[#4ade80]/35 bg-[#12101a] rounded-md px-3.5 py-2.5 text-xs text-[#4ade80]">
              {statusMsg}
            </div>
          )}

          {checkingAuth ? (
            <div className="py-8 text-center text-sm text-[#958bab]">
              Checking Google Drive session…
            </div>
          ) : !token ? (
            <div className="space-y-5 py-3">
              <div className="space-y-2">
                <h3 className="text-base font-semibold text-[#ece8f5]">
                  Save backups safely to your Google Drive
                </h3>
                <p className="text-sm text-[#958bab] leading-relaxed">
                  Connect Google Drive to back up all {store.projects.length} local Shaj Kotha
                  order sheet(s) as JSON files and restore them anytime on phone or desktop. This
                  app only accesses the backup files it creates.
                </p>
              </div>

              <button
                type="button"
                onClick={handleConnect}
                disabled={signingIn}
                className="inline-flex items-center justify-center gap-3 w-full sm:w-auto px-5 h-11 rounded-md bg-white text-[#1f1f1f] border border-[#dadce0] text-sm font-medium hover:bg-[#f8f9fa] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
                {signingIn ? 'Connecting…' : 'Sign in with Google'}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Connected account strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#332b47]">
                <div className="flex items-center gap-2.5 min-w-0">
                  {user?.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Google Account'}
                      referrerPolicy="no-referrer"
                      className="w-7 h-7 rounded-full border border-[#332b47] shrink-0"
                    />
                  ) : null}
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#ece8f5] truncate">
                      {user?.displayName || 'Google Drive connected'}
                    </div>
                    <div className="text-[11px] text-[#958bab] truncate">
                      {user?.email}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#332b47] text-xs text-[#958bab] hover:text-[#ece8f5] hover:bg-[#221c33] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </div>

              {/* Primary Save Action */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-[#958bab]">
                  Current browser data: <span className="text-[#ece8f5] font-mono-num">{store.projects.length}</span>{' '}
                  {store.projects.length === 1 ? 'project' : 'projects'}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => loadBackups(token)}
                    disabled={loadingFiles || busyAction !== null}
                    title="Refresh backup list"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#332b47] text-xs font-medium text-[#c6bed9] hover:text-[#ece8f5] hover:bg-[#221c33] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingFiles ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveNew}
                    disabled={busyAction !== null}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#a78bfa] text-[#12101a] text-xs font-semibold hover:bg-[#c4b5fd] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <CloudUpload className="w-3.5 h-3.5" />
                    {busyAction === 'create' ? 'Saving…' : 'Save new backup'}
                  </button>
                </div>
              </div>

              {/* Explicit Confirmation Banner for Mutating / Destructive Actions */}
              {pendingConfirm && (
                <div className="border border-[#f87171]/45 bg-[#12101a] rounded-md p-3.5 space-y-3">
                  <p className="text-xs text-[#ece8f5] leading-relaxed">
                    {pendingConfirm.type === 'restore' && (
                      <>
                        Replace your current browser order sheets with{' '}
                        <span className="font-semibold">{pendingConfirm.file.name}</span>? Consider
                        saving a new backup first if you have unsaved changes.
                      </>
                    )}
                    {pendingConfirm.type === 'overwrite' && (
                      <>
                        Overwrite <span className="font-semibold">{pendingConfirm.file.name}</span>{' '}
                        in Google Drive with your current {store.projects.length} project(s)?
                      </>
                    )}
                    {pendingConfirm.type === 'delete' && (
                      <>
                        Permanently delete{' '}
                        <span className="font-semibold">{pendingConfirm.file.name}</span> from
                        Google Drive? This action cannot be undone.
                      </>
                    )}
                  </p>
                  <div className="flex items-center gap-2 justify-end">
                    <button
                      type="button"
                      onClick={() => setPendingConfirm(null)}
                      className="px-3 py-1.5 rounded-md border border-[#332b47] text-xs font-medium text-[#c6bed9] hover:text-[#ece8f5] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmAction}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                        pendingConfirm.type === 'delete'
                          ? 'bg-[#f87171] text-[#12101a] hover:opacity-90'
                          : 'bg-[#a78bfa] text-[#12101a] hover:bg-[#c4b5fd]'
                      }`}
                    >
                      {pendingConfirm.type === 'restore'
                        ? 'Restore backup'
                        : pendingConfirm.type === 'overwrite'
                        ? 'Confirm update'
                        : 'Delete file'}
                    </button>
                  </div>
                </div>
              )}

              {/* Saved Drive Backups List */}
              <div className="border border-[#332b47] rounded-md overflow-hidden bg-[#1e1929]">
                {loadingFiles ? (
                  <div className="divide-y divide-[#332b47]">
                    {Array.from({ length: 3 }).map((_, idx) => (
                      <div key={idx} className="px-3.5 py-3 animate-pulse flex items-center gap-3">
                        <div className="h-3.5 w-48 rounded bg-[#2a2240]" />
                        <div className="ml-auto h-3 w-16 rounded bg-[#2a2240]" />
                      </div>
                    ))}
                  </div>
                ) : files.length === 0 ? (
                  <div className="py-8 px-4 text-center space-y-1">
                    <p className="text-sm font-medium text-[#ece8f5]">No backups in Drive yet</p>
                    <p className="text-xs text-[#958bab]">
                      Click &ldquo;Save new backup&rdquo; above to upload your first Shaj Kotha
                      snapshot.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-[#332b47]">
                    {files.map((file) => {
                      const sizeLabel = formatBytes(file.size);
                      return (
                        <li
                          key={file.id}
                          className="px-3.5 py-3 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-medium text-[#ece8f5] truncate">
                              {file.name}
                            </div>
                            <div className="text-[11px] text-[#958bab] font-mono-num mt-0.5">
                              {formatFileTime(file.modifiedTime)}
                              {sizeLabel ? ` · ${sizeLabel}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setPendingConfirm({ type: 'restore', file })}
                              disabled={busyAction !== null}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#332b47] text-[11px] font-medium text-[#ece8f5] hover:bg-[#2a2240] disabled:opacity-50 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3 text-[#a78bfa]" />
                              Restore
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingConfirm({ type: 'overwrite', file })}
                              disabled={busyAction !== null}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#332b47] text-[11px] font-medium text-[#c6bed9] hover:bg-[#2a2240] disabled:opacity-50 cursor-pointer"
                            >
                              Update
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingConfirm({ type: 'delete', file })}
                              disabled={busyAction !== null}
                              aria-label={`Delete ${file.name}`}
                              className="p-1.5 rounded text-[#958bab] hover:text-[#f87171] hover:bg-[#2a2240] disabled:opacity-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
