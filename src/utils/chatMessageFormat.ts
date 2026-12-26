interface ChatImageMessage {
  type?: string;
  imageInfo?: string | null;
  localImageUri?: string | null;
  fileId?: string | null;
  file?: {
    kind?: string;
    mimeType?: string;
    downloadUrl?: string;
  } | null;
}

interface StatusMessage {
  status?: Record<string, { read?: boolean; delivered?: boolean }>;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatMessageTime(dateString?: string): string {
  if (!dateString) return '';
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function getMessageImageUri(
  item: ChatImageMessage,
  options: { baseUrl: string; webImageUris?: Record<string, string> }
): string | null {
  const { baseUrl, webImageUris } = options;
  if (item.file?.kind === 'FILE' || item.type === 'FILE') return null;
  if (item.file?.mimeType && !item.file.mimeType.startsWith('image/')) return null;
  if (item.localImageUri) return item.localImageUri;
  if (item.imageInfo) return item.imageInfo;
  if (item.fileId && webImageUris?.[item.fileId]) {
    return webImageUris[item.fileId];
  }
  if (item.fileId) return `${baseUrl}/file/${item.fileId}/download`;
  if (item.file?.downloadUrl) return `${baseUrl}${item.file.downloadUrl}`;
  return null;
}

export function getOutgoingStatus(
  item: StatusMessage,
  options: { isMine: boolean; isPending: boolean; isFailed: boolean; userId?: string }
): string | null {
  const { isMine, isPending, isFailed, userId } = options;
  if (!isMine || isPending || isFailed) return null;
  let status = 'Sent';
  if (item.status) {
    const otherStatuses = Object.entries(item.status).filter(([id]) => id !== userId);
    if (otherStatuses.length > 0) {
      const anyRead = otherStatuses.some(([, s]) => s.read);
      const anyDelivered = otherStatuses.some(([, s]) => s.delivered);
      if (anyRead) status = 'Read';
      else if (anyDelivered) status = 'Delivered';
      else status = 'Sent';
    }
  }
  return status;
}
