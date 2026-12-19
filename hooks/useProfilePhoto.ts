import { useCallback, useState } from 'react';
import { Keyboard } from 'react-native';
import {
  persistProfilePhoto,
  pickImageFromLibrary,
} from '../utils/profilePhoto';

type UseProfilePhotoOptions = {
  persist?: boolean;
};

export function useProfilePhoto(initialUri: string | null = null, options: UseProfilePhotoOptions = {}) {
  const persist = options.persist !== false;
  const [photoUri, setPhotoUri] = useState<string | null>(initialUri);
  const [photoVersion, setPhotoVersion] = useState(0);
  const [cropUri, setCropUri] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const openPicker = useCallback(() => {
    Keyboard.dismiss();
    setPickerOpen(true);
  }, []);

  const closePicker = useCallback(() => {
    setPickerOpen(false);
  }, []);

  const chooseFromLibrary = useCallback(async () => {
    setPickerOpen(false);
    const uri = await pickImageFromLibrary();
    if (uri) setCropUri(uri);
  }, []);

  const onCropConfirm = useCallback(async (croppedUri: string) => {
    const saved = persist ? await persistProfilePhoto(croppedUri) : croppedUri;
    setPhotoUri(saved);
    setPhotoVersion(value => value + 1);
    setCropUri(null);
  }, [persist]);

  const onCropCancel = useCallback(() => {
    setCropUri(null);
  }, []);

  return {
    photoUri,
    photoVersion,
    cropUri,
    pickerOpen,
    setPhotoUri,
    openPicker,
    closePicker,
    chooseFromLibrary,
    onCropConfirm,
    onCropCancel,
  };
}
