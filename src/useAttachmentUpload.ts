import { useRef, useState } from "react";
import { errorMessage } from "./format";
import type { SupportAttachment } from "./types";

export function useAttachmentUpload(uploadFile: (file: File) => Promise<SupportAttachment>) {
  const [attachments, setAttachments] = useState<SupportAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function uploadFiles(files: FileList | File[]) {
    const list = Array.from(files);
    if (list.length === 0) return;
    setUploadError("");
    setUploading(true);
    try {
      const uploaded: SupportAttachment[] = [];
      for (const file of list) {
        uploaded.push(await uploadFile(file));
      }
      setAttachments((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setUploadError(errorMessage(err));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function removeAttachment(id: string) {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  }

  function clearAttachments() {
    setAttachments([]);
  }

  function clearError() {
    setUploadError("");
  }

  return {
    attachments,
    uploading,
    uploadError,
    fileInputRef,
    uploadFiles,
    removeAttachment,
    clearAttachments,
    clearError,
  };
}
