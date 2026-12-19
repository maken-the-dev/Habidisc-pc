import { Image, ImageSourcePropType } from 'react-native';

/** Resolve a bundled image to a URI on native and web. */
export function assetUri(source: ImageSourcePropType | number | string): string | undefined {
  if (typeof source === 'string') return source;
  if (source && typeof source === 'object' && !Array.isArray(source) && 'uri' in source) {
    return source.uri;
  }
  if (typeof Image.resolveAssetSource === 'function') {
    return Image.resolveAssetSource(source as number)?.uri;
  }
  return undefined;
}
