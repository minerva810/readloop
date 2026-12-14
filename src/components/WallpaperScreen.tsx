import type { PropsWithChildren } from 'react';
import { Image, StyleSheet, View } from 'react-native';

// Only the empty room background is used here.  Bookshelf, fox and buttons
// are separate assets on HomeScreen and are deliberately NOT part of this image.
const ROOM = require('../../assets/images/background.png');

export function WallpaperScreen({ children }: PropsWithChildren) {
  return (
    <View style={styles.root}>
      <Image
        pointerEvents="none"
        source={ROOM}
        resizeMode="cover"
        style={styles.wallpaper}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5E9D8' },
  wallpaper: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
    opacity: 0.6,
    transform: [{ scaleX: -1 }],
  },
});
