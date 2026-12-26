import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { showMessageAlert } from '../../utils/dialogs';

export function useChatComposer({
  conversationId,
  enqueue,
  isSending,
  shouldScrollToEndRef,
  sendTypingStart,
  sendTypingStop,
}) {
  const [inputText, setInputText] = useState('');
  const [isPickingImage, setIsPickingImage] = useState(false);
  const inputRef = useRef('');
  const pickerActive = useRef(false);
  const typingTimeoutRef = useRef(null);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
    };
  }, [conversationId]);

  const setComposerText = useCallback((text) => {
    inputRef.current = text;
    setInputText(text);
  }, []);

  const handleInputChange = useCallback((text) => {
    setComposerText(text);
    if (text.trim().length > 0) {
      sendTypingStart(conversationId);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        sendTypingStop(conversationId);
      }, 1500);
    } else {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      sendTypingStop(conversationId);
    }
  }, [setComposerText, sendTypingStart, sendTypingStop, conversationId]);

  const isSendBusy = isSending || isPickingImage;

  const handleSend = () => {
    const content = inputRef.current.trim();
    if (!content || isSendBusy || pickerActive.current) return;
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    sendTypingStop(conversationId);
    shouldScrollToEndRef.current = true;
    // Clear only after the outbox has retained a retryable copy of the message.
    if (enqueue({ conversation_id: conversationId, content })) {
      setComposerText('');
    }
  };

  const handleAttachmentPress = () => {
    if (isSendBusy || pickerActive.current) return;

    // Web pickers must open directly from a user interaction; native Alert is a no-op on web.
    if (Platform.OS === 'web') {
      void handlePickMedia('library');
      return;
    }

    Alert.alert(
      'Send image',
      'Choose photo source',
      [
        {
          text: 'Camera',
          onPress: () => handlePickMedia('camera'),
        },
        {
          text: 'Photo library',
          onPress: () => handlePickMedia('library'),
        },
        {
          text: 'Cancel',
          style: 'cancel',
        },
      ]
    );
  };

  const handlePickMedia = async (source) => {
    if (isSendBusy || pickerActive.current) return;
    pickerActive.current = true;
    setIsPickingImage(true);
    const draft = inputRef.current;
    try {
      let result;

      if (source === 'camera') {
        const cameraPerm = await ImagePicker.requestCameraPermissionsAsync();
        if (!cameraPerm.granted) {
          showMessageAlert(
            'Camera access needed',
            'Allow camera access in your settings to take and send photos.'
          );
          return;
        }

        result = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          quality: 0.9,
          base64: true,
        });
      } else {
        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          quality: 0.9,
          base64: true,
        });
      }

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const asset = result.assets[0];
      if (!asset.base64) {
        showMessageAlert('Error', 'Unable to retrieve image data.');
        return;
      }

      const mimeType = asset.mimeType || 'image/jpeg';
      const fileName = asset.fileName || `photo_${Date.now()}.jpg`;
      const base64Data = `data:${mimeType};base64,${asset.base64}`;

      shouldScrollToEndRef.current = true;
      const clientId = enqueue(
        {
          conversation_id: conversationId,
          content: draft.trim() || undefined,
        },
        {
          localImageUri: asset.uri,
          attachment: {
            file_name: fileName,
            mime_type: mimeType,
            data: base64Data,
          },
        }
      );
      if (clientId && inputRef.current === draft) setComposerText('');
    } catch (err) {
      showMessageAlert('Photo unavailable', err?.message || 'Failed to select an image. Your draft has been kept.');
    } finally {
      pickerActive.current = false;
      setIsPickingImage(false);
    }
  };

  return {
    inputText,
    inputRef,
    setComposerText,
    handleInputChange,
    handleSend,
    handleAttachmentPress,
    isPickingImage,
    isSendBusy,
  };
}
