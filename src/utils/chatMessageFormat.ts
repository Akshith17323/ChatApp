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

export interface ImageSize {
  width: number;
  height: number;
}

/** Widest a message photo can render inside the bubble. */
export const MESSAGE_IMAGE_MAX_WIDTH = 220;
/** Tallest a message photo can render, so portrait shots stay scrollable. */
export const MESSAGE_IMAGE_MAX_HEIGHT = 280;

/**
 * Fits an image inside the message box while keeping its aspect ratio.
 * Images smaller than the box are not stretched, and the natural size is only
 * known after the image loads, so callers get a square placeholder until then.
 */
export function getMessageImageSize(
  naturalWidth?: number | null,
  naturalHeight?: number | null,
  max: ImageSize = { width: MESSAGE_IMAGE_MAX_WIDTH, height: MESSAGE_IMAGE_MAX_HEIGHT }
): ImageSize {
  const width = Number(naturalWidth);
  const height = Number(naturalHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: max.width, height: max.width };
  }
  const scale = Math.min(max.width / width, max.height / height, 1);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

interface ImageLoadEventLike {
  nativeEvent?: {
    // Native iOS/Android report the decoded image size here.
    source?: { width?: number; height?: number };
    // react-native-web forwards the DOM load event, whose target is the <img>.
    target?: { naturalWidth?: number; naturalHeight?: number };
  };
}

/** Reads the decoded image size out of an Image `onLoad` event, if it is there. */
export function getLoadedImageSize(event?: ImageLoadEventLike | null): ImageSize | null {
  const native = event?.nativeEvent;
  const width = Number(native?.source?.width ?? native?.target?.naturalWidth);
  const height = Number(native?.source?.height ?? native?.target?.naturalHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  return { width, height };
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
