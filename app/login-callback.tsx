import { useEffect } from 'react';
import { Text, View } from 'react-native';

function appReturnUrl() {
  if (typeof window === 'undefined') return 'forge://login-callback';
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash.replace(/^#/, '');
  if (hash) {
    new URLSearchParams(hash).forEach((value, key) => {
      if (!params.has(key)) params.set(key, value);
    });
  }
  const query = params.toString();
  return `intent://login-callback${query ? `?${query}` : ''}#Intent;scheme=forge;package=com.maken.dev.forge;end`;
}

/** Android Google sign-in lands here, then returns to the app. */
export default function LoginCallbackRoute() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.location.replace(appReturnUrl());
  }, []);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <Text>Returning to Habidisc…</Text>
    </View>
  );
}
