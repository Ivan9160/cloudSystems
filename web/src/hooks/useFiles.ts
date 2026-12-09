import { useCallback, useEffect, useRef, useState } from "react";
import { api, getAccessToken } from "../api";
import type { CloudFile, UploadIntent } from "../types";
export function useFiles() {
  const [files, setFiles] = useState<CloudFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [uploading, setUploading] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const uploadLock = useRef(false);
  const requestId = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    try {
      const data = await api<CloudFile[]>("/files");
      if (id === requestId.current)
        setFiles(data);
    }
    catch (cause) {
      if (id === requestId.current)
        setError((cause as Error).message);
    }
    finally {
      if (id === requestId.current)
        setLoading(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
    return () => { requestId.current++; };
  }, [refresh]);
  async function upload(selected: File[], existing?: CloudFile) {
    if (uploadLock.current || selected.length === 0)
      return;
    uploadLock.current = true;
    setError("");
    setNotice("");
    const token = getAccessToken();
    const sameSession = () => token !== null && token === getAccessToken();
    const failures: string[] = [];
    let completed = 0;
    try {
      for (const file of selected) {
        if (!sameSession()) break;
        setUploading(`${file.name} (${completed + failures.length + 1}/${selected.length})`);
        let fileId = existing?.id;
        let intent: UploadIntent | undefined;
        try {
          if (!file.size) throw new Error("Empty files are not supported.");
          if (file.name.length > 255) throw new Error("File name exceeds 255 characters.");
          if (!fileId) {
            const created = await api<{
              id: string;
            }>("/files", {
              method: "POST",
              body: JSON.stringify({ name: file.name })
            });
            fileId = created.id;
          }
          if (!sameSession()) break;
          intent = await api<UploadIntent>(`/files/${fileId}/versions`, {
            method: "POST",
            body: JSON.stringify({ mimeType: file.type || "application/octet-stream", size: file.size })
          });
          if (!sameSession()) break;
          const form = new FormData();
          for (const [key, value] of Object.entries(intent.uploadFields))
            form.append(key, value);
          form.append("file", file);
          const response = await fetch(intent.uploadUrl, { method: "POST", body: form });
          if (!response.ok)
            throw new Error(`S3 upload failed (${response.status})`);
          if (!sameSession()) break;
          await api(`/files/${fileId}/versions/${intent.version}/complete`, { method: "POST" });
          completed++;
        }
        catch (cause) {
          if (sameSession() && intent && fileId) {
            await api(`/files/${fileId}/versions/${intent.version}/fail`, { method: "POST" }).catch(() => undefined);
          }
          failures.push(`${file.name}: ${(cause as Error).message}`);
        }
      }
      if (!sameSession()) return;
      if (completed)
        setNotice(`${completed} ${completed === 1 ? "file" : "files"} uploaded successfully.`);
      if (failures.length)
        setError(failures.join("; "));
      await refresh();
      setRevision(value => value + 1);
    }
    finally {
      uploadLock.current = false;
      setUploading(null);
    }
  }
  async function download(fileId: string, version: number) {
    setError("");
    try {
      const { downloadUrl } = await api<{
        downloadUrl: string;
      }>(`/files/${fileId}/versions/${version}/download`);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.rel = "noopener noreferrer";
      document.body.append(link);
      link.click();
      link.remove();
    }
    catch (cause) {
      setError((cause as Error).message);
    }
  }
  async function preview(fileId: string, version: number) {
    setError("");
    const tab = window.open("about:blank", "_blank");
    if (!tab) {
      setError("Allow pop-ups to preview files in a new tab.");
      return;
    }
    tab.opener = null;
    try {
      const { downloadUrl } = await api<{ downloadUrl: string }>(`/files/${fileId}/versions/${version}/preview`);
      if (!tab.closed) tab.location.replace(downloadUrl);
    }
    catch (cause) {
      tab.close();
      setError((cause as Error).message);
    }
  }
  return { files, loading, error, notice, uploading, revision, refresh, upload, download, preview, setError, setNotice };
}
