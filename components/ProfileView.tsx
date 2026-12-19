import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import { useProfilePhoto } from '../hooks/useProfilePhoto';
import { loadProfilePhotoUri } from '../utils/profilePhoto';
import { AccountSyncCard } from './AccountSyncCard';
import { ImageCropModal } from './ImageCropModal';
import { ProfileAvatar } from './ProfileAvatar';
import { ProfilePhotoDialog } from './ProfilePhotoDialog';

const USER_NAME_KEY = 'user-name';

export function ProfileView({
  photoUri,
  onBack,
  onPhotoChange,
}: {
  photoUri?: string | null;
  onBack: () => void;
  onPhotoChange?: (uri: string | null) => void;
}) {
  const { theme } = useAppTheme();
  const [name, setName] = useState('Disciple');
  const {
    photoUri: currentPhoto,
    photoVersion,
    cropUri,
    pickerOpen,
    setPhotoUri,
    openPicker,
    closePicker,
    chooseFromLibrary,
    onCropConfirm,
    onCropCancel,
  } = useProfilePhoto(photoUri ?? null);

  useEffect(() => {
    setPhotoUri(photoUri ?? null);
  }, [photoUri, setPhotoUri]);

  useEffect(() => {
    AsyncStorage.getItem(USER_NAME_KEY).then((saved) => {
      if (saved?.trim()) setName(saved.trim());
    }).catch(() => {});
  }, []);

  const saveName = (value: string) => {
    const next = value.trim() || 'Disciple';
    setName(next);
    AsyncStorage.setItem(USER_NAME_KEY, next).catch(() => {});
  };

  return (
    <View style={[styles.screen, { backgroundColor: theme.colors.bg }]}>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <TouchableOpacity
          style={[styles.backButton, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}
          onPress={onBack}
          activeOpacity={0.7}
        >
          <Ionicons name="chevron-back" size={26} color={theme.colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: theme.colors.text }]}>Profile</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.identity}>
          <ProfileAvatar
            key={photoVersion}
            uri={currentPhoto}
            size={96}
            borderColor={theme.colors.primary}
            backgroundColor={theme.colors.surface}
            badgeColor={theme.colors.primary}
            onPress={openPicker}
          />
          <TextInput
            value={name}
            onChangeText={setName}
            onBlur={() => saveName(name)}
            onSubmitEditing={() => saveName(name)}
            placeholder="Your name"
            placeholderTextColor={theme.colors.textMuted}
            style={[styles.nameInput, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}
          />
        </View>
        <AccountSyncCard />
      </ScrollView>

      <ProfilePhotoDialog
        visible={pickerOpen}
        photoUri={currentPhoto}
        name={name}
        onClose={closePicker}
        onChoosePhoto={chooseFromLibrary}
      />
      <ImageCropModal
        visible={!!cropUri}
        imageUri={cropUri}
        accentColor={theme.colors.primary}
        onCancel={onCropCancel}
        onConfirm={async (croppedUri) => {
          await onCropConfirm(croppedUri);
          const saved = await loadProfilePhotoUri();
          onPhotoChange?.(saved);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  identity: {
    alignItems: 'center',
    gap: 14,
    marginBottom: 16,
  },
  nameInput: {
    width: '100%',
    maxWidth: 360,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
});
