import { Texturina_700Bold, useFonts } from '@expo-google-fonts/texturina';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import { ProfileAvatar } from './ProfileAvatar';

type ProfilePhotoDialogProps = {
  visible: boolean;
  photoUri: string | null;
  name?: string;
  onClose: () => void;
  onChoosePhoto: () => void;
};

export function ProfilePhotoDialog({
  visible,
  photoUri,
  name,
  onClose,
  onChoosePhoto,
}: ProfilePhotoDialogProps) {
  const { theme } = useAppTheme();
  const { dialogWidth } = useDeviceLayout();
  const [fontsLoaded] = useFonts({ Texturina_700Bold });

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />

        <View style={[styles.dialog, { width: dialogWidth, backgroundColor: theme.colors.dialogBg, borderColor: theme.colors.dialogBorder }]}>
          <View style={styles.topBar}>
            <TouchableOpacity
              style={[styles.backButton, { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.border }]}
              onPress={onClose}
              activeOpacity={0.8}
              accessibilityLabel="Back"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="arrow-back" size={18} color={theme.colors.dialogInk} />
              <Text style={[styles.backText, { color: theme.colors.dialogInk }]}>Back</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.preview}>
            <ProfileAvatar
              uri={photoUri}
              size={96}
              borderColor={theme.colors.primary}
              backgroundColor={theme.colors.surface}
              badgeColor={theme.colors.primary}
              showEditBadge={false}
            />
          </View>

          <Text
            style={[
              styles.title,
              fontsLoaded && styles.titleFont,
              { color: theme.colors.dialogInk },
            ]}
            numberOfLines={2}
          >
            {name?.trim() || 'Habidisc'}
          </Text>

          <TouchableOpacity
            style={[styles.action, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}
            onPress={onChoosePhoto}
            activeOpacity={0.8}
          >
            <View style={[styles.actionIcon, { backgroundColor: theme.colors.primarySoft }]}>
              <Ionicons name="image-outline" size={20} color={theme.colors.primary} />
            </View>
            <Text style={[styles.actionLabel, { color: theme.colors.dialogInk }]}>Choose photo</Text>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.dialogMuted} />
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dialog: {
    borderRadius: 22,
    padding: 20,
    paddingTop: 16,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 16,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  backText: {
    fontSize: 14,
    fontWeight: '700',
  },
  preview: {
    alignItems: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.4,
    lineHeight: 34,
    marginBottom: 14,
  },
  titleFont: {
    fontFamily: 'Texturina_700Bold',
    fontWeight: 'normal',
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  actionIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
  },
});
