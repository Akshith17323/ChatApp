import { messageApi } from '../../api/messageApi';
import { confirmMessageAction, showMessageAlert } from '../../utils/dialogs';

export function useMessageActions({
  refetch,
  retry,
  discard,
  isSendBusy,
  inputRef,
  setComposerText,
  shouldScrollToEndRef,
}) {
  const handleDeleteMessage = (item) => {
    confirmMessageAction(
      'Delete message',
      'Are you sure you want to delete this message? This action cannot be undone.',
      'Delete',
      async () => {
        try {
          await messageApi.deleteMessage(item.id);
          refetch();
        } catch (err) {
          showMessageAlert('Could not delete message', err?.message || 'Failed to delete message');
        }
      }
    );
  };

  const handleRetry = (message) => {
    if (isSendBusy) return;
    const retryMessage = () => {
      shouldScrollToEndRef.current = true;
      retry(message.clientId);
    };
    if (message.deliveryUncertain) {
      confirmMessageAction(
        'Delivery unconfirmed',
        'The server may have received this message before the connection failed. Retrying could send it again.',
        'Retry anyway',
        retryMessage
      );
    } else {
      retryMessage();
    }
  };

  const handleEditFailed = (message) => {
    const restore = () => {
      if (discard(message.clientId)) setComposerText(message.content || '');
    };
    const warnings = [];
    if (message.deliveryUncertain) {
      warnings.push('The server may have received this message. Sending it again could create a duplicate.');
    }
    if (inputRef.current.trim()) {
      warnings.push('Restore this failed message instead of your current draft?');
    }
    if (warnings.length > 0) {
      confirmMessageAction('Restore failed message?', warnings.join('\n\n'), 'Restore', restore);
    } else {
      restore();
    }
  };

  return { handleDeleteMessage, handleRetry, handleEditFailed };
}
