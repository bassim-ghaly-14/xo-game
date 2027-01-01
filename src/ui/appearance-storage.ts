import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import type { Player } from '../engine';
import {
  CUSTOMIZATION_STORAGE_VERSION,
  decodeSavedCustomization,
  type GameCustomization,
} from './appearance-model';

const STORAGE_KEY = '@xo/game-customization';
const AVATAR_DIRECTORY = 'xo-custom-avatars/';

const MIME_EXTENSIONS: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

interface StoredCustomization {
  version: number;
  customization: GameCustomization;
}

export interface CustomizationLoadResult {
  customization: GameCustomization;
  warning: string | null;
}

export async function loadCustomization(): Promise<CustomizationLoadResult> {
  const saved = await AsyncStorage.getItem(STORAGE_KEY);
  const decoded = decodeSavedCustomization(saved);
  if (decoded.shouldClearStoredValue) await AsyncStorage.removeItem(STORAGE_KEY);
  return {
    customization: decoded.customization,
    warning: decoded.warning,
  };
}

export async function saveCustomization(
  customization: GameCustomization,
): Promise<void> {
  const stored: StoredCustomization = {
    version: CUSTOMIZATION_STORAGE_VERSION,
    customization,
  };
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
}

export async function getAvatarSourceSize(
  uri: string,
  base64: string | null,
): Promise<number> {
  if (Platform.OS === 'web') {
    if (base64 === null) {
      throw new Error('This browser could not measure the selected image.');
    }
    return Math.ceil(base64.length * 0.75);
  }

  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists || info.isDirectory) {
    throw new Error('The selected image is no longer available.');
  }
  return info.size;
}

export async function storeAvatar(
  sourceUri: string,
  mimeType: string,
  player: Player,
  base64: string | null,
): Promise<string> {
  const extension = MIME_EXTENSIONS[mimeType];
  if (extension === undefined) {
    throw new Error('Choose a JPEG, PNG, or WebP image.');
  }

  if (Platform.OS === 'web') {
    if (base64 === null) {
      throw new Error('This browser could not read the selected image.');
    }
    return `data:${mimeType};base64,${base64}`;
  }

  const documentDirectory = FileSystem.documentDirectory;
  if (documentDirectory === null) {
    throw new Error('App storage is unavailable for saving this image.');
  }

  const directory = `${documentDirectory}${AVATAR_DIRECTORY}`;
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });

  const destination = `${directory}${player}-${Date.now()}-${nextAvatarId++}.${extension}`;
  await FileSystem.copyAsync({ from: sourceUri, to: destination });
  return destination;
}

export async function deleteStoredAvatar(uri: string): Promise<void> {
  if (Platform.OS === 'web') return;

  const documentDirectory = FileSystem.documentDirectory;
  if (documentDirectory === null) {
    throw new Error('App storage is unavailable for removing this image.');
  }

  if (!uri.startsWith(`${documentDirectory}${AVATAR_DIRECTORY}`)) return;
  await FileSystem.deleteAsync(uri, { idempotent: true });
}

let nextAvatarId = 0;
