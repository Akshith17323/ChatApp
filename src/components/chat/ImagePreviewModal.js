import React from 'react';
import { Image, Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../context/ThemeContext';
import AnimatedPressable from '../AnimatedPressable';

export default function ImagePreviewModal({ previewImage, onClose, authHeader, baseUrl }) {
  const { reduceMotion } = useAppTheme();

  return (
    <Modal
      visible={!!previewImage}
      transparent={true}
      animationType={reduceMotion ? 'none' : 'fade'}
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <SafeAreaView style={styles.modalSafeArea}>
          <AnimatedPressable
            style={styles.modalCloseBtn}
            onPress={onClose}
            activeOpacity={0.7}
            accessibilityLabel="Close photo preview"
          >
            <Ionicons name="close" size={28} color="#FFFFFF" />
          </AnimatedPressable>
          {previewImage && (
            <Image
              source={{
                uri: previewImage,
                headers:
                  authHeader && previewImage.startsWith(`${baseUrl}/`)
                    ? { Authorization: authHeader }
                    : undefined,
              }}
              style={styles.fullscreenImage}
              resizeMode="contain"
            />
          )}
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.92)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalSafeArea: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCloseBtn: {
    position: 'absolute',
    top: 16,
    right: 16,
    zIndex: 10,
    padding: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  fullscreenImage: {
    width: '94%',
    height: '80%',
  },
});
