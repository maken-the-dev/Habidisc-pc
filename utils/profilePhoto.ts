import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Image } from 'react-native';

export const USER_PHOTO_KEY = 'user-photo';

function loadImagePicker() {
  try {
    return require('expo-image-picker') as typeof import('expo-image-picker');
  } catch {
    return null;
  }
}

function loadImageManipulator() {
  try {
    return require('expo-image-manipulator') as typeof import('expo-image-manipulator');
  } catch {
    return null;
  }
}

export async function loadProfilePhotoUri(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(USER_PHOTO_KEY);
  } catch {
    return null;
  }
}

export async function persistProfilePhoto(sourceUri: string): Promise<string> {
  if (sourceUri.startsWith('data:image/')) {
    await AsyncStorage.setItem(USER_PHOTO_KEY, sourceUri);
    return sourceUri;
  }

  const manipulator = loadImageManipulator();
  if (!manipulator) {
    await AsyncStorage.setItem(USER_PHOTO_KEY, sourceUri);
    return sourceUri;
  }

  try {
    const result = await manipulator.manipulateAsync(sourceUri, [], {
      compress: 0.85,
      format: manipulator.SaveFormat.JPEG,
      base64: true,
    });
    const dataUri = result.base64 ? `data:image/jpeg;base64,${result.base64}` : result.uri;
    await AsyncStorage.setItem(USER_PHOTO_KEY, dataUri);
    return dataUri;
  } catch {
    await AsyncStorage.setItem(USER_PHOTO_KEY, sourceUri);
    return sourceUri;
  }
}

export async function pickImageFromLibrary(): Promise<string | null> {
  const ImagePicker = loadImagePicker();
  if (!ImagePicker) {
    Alert.alert('Rebuild needed', 'Stop the current run, then start Android again so photo access can be added.');
    return null;
  }

  try {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Photos needed', 'Allow photo access to set your profile picture.');
      return null;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 1,
    });

    if (result.canceled || !result.assets[0]?.uri) {
      return null;
    }
    return result.assets[0].uri;
  } catch {
    Alert.alert('Rebuild needed', 'Stop the current run, then start Android again so photo access can be added.');
    return null;
  }
}

export async function prepareImageForCrop(uri: string): Promise<{ uri: string; width: number; height: number }> {
  const manipulator = loadImageManipulator();
  if (manipulator) {
    const result = await manipulator.manipulateAsync(uri, [], {
      compress: 1,
      format: manipulator.SaveFormat.JPEG,
    });
    return { uri: result.uri, width: result.width, height: result.height };
  }

  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => resolve({ uri, width, height }),
      () => reject(new Error('Could not read image size'))
    );
  });
}

export async function cropImageToSquare(
  uri: string,
  crop: { originX: number; originY: number; width: number; height: number },
  imageSize: { width: number; height: number }
): Promise<string> {
  const side = Math.max(1, Math.round(Math.min(crop.width, crop.height, imageSize.width, imageSize.height)));
  const maxX = Math.max(0, imageSize.width - side);
  const maxY = Math.max(0, imageSize.height - side);
  const originX = Math.min(Math.max(0, Math.round(crop.originX)), maxX);
  const originY = Math.min(Math.max(0, Math.round(crop.originY)), maxY);

  const manipulator = loadImageManipulator();
  if (!manipulator) {
    return uri;
  }

  try {
    const result = await manipulator.manipulateAsync(
      uri,
      [
        { crop: { originX, originY, width: side, height: side } },
        { resize: { width: 512, height: 512 } },
      ],
      { compress: 0.85, format: manipulator.SaveFormat.JPEG, base64: true }
    );
    return result.base64 ? `data:image/jpeg;base64,${result.base64}` : result.uri;
  } catch (error) {
    console.error('Failed to crop photo:', error);
    return uri;
  }
}
