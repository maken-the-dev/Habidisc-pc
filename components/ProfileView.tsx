import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import { useProfilePhoto } from '../hooks/useProfilePhoto';
import { loadProfilePhotoUri } from '../utils/profilePhoto';
import { AccountSyncCard } from './AccountSyncCard';
import { ImageCropModal } from './ImageCropModal';
import { ProfileAvatar } from './ProfileAvatar';
import { ProfilePhotoDialog } from './ProfilePhotoDialog';
import { SettingsGroup, SettingsHeader, SettingsRow } from './SettingsChrome';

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
  const { desktop } = useDeviceLayout();
  const [name, setName] = useState('Disciple');
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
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

  const body = (
    <>
      <SettingsGroup title="Profile">
        <SettingsRow
          onPress={openPicker}
          leading={
            <ProfileAvatar
              key={photoVersion}
              uri={currentPhoto}
              size={28}
              borderColor={theme.colors.border}
              backgroundColor={theme.colors.surfaceAlt}
              showEditBadge={false}
            />
          }
          label="Photo"
          trailing={<Text style={{ color: theme.colors.textMuted, fontSize: 13 }}>Change</Text>}
        />
        <View style={[styles.nameRow, { borderBottomColor: sessionEmail ? theme.colors.border : 'transparent' }]}>
          <Text style={[styles.nameLabel, { color: theme.colors.text }]}>Name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            onBlur={() => saveName(name)}
            onSubmitEditing={() => saveName(name)}
            placeholder="Your name"
            placeholderTextColor={theme.colors.textMuted}
            style={[styles.nameInput, { color: theme.colors.text }]}
          />
        </View>
        {sessionEmail ? (
          <SettingsRow
            last
            label="Email"
            trailing={
              <Text style={{ color: theme.colors.textMuted, fontSize: 13 }} numberOfLines={1}>
                {sessionEmail}
              </Text>
            }
          />
        ) : null}
      </SettingsGroup>
      <AccountSyncCard onSessionChange={setSessionEmail} />
    </>
  );

  return (
    <View style={[styles.screen, { backgroundColor: theme.colors.bg }]}>
      <SettingsHeader title="Account" onBack={onBack} />

      <ScrollView
        contentContainerStyle={desktop ? styles.desktopContent : styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {body}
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
  content: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 40,
  },
  desktopContent: {
    paddingHorizontal: 40,
    paddingTop: 36,
    paddingBottom: 40,
    maxWidth: 720,
    width: '100%',
  },
  nameRow: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  nameLabel: {
    fontSize: 14,
    fontWeight: '500',
    width: 72,
  },
  nameInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'right',
    paddingVertical: 8,
  },
});
