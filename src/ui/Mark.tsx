import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { Player } from '../engine';
import type { PlayerAppearance } from './appearance-model';
import { C } from './theme';

export function Mark({
  player,
  size,
  appearance,
}: {
  player: Player;
  size: number;
  appearance?: PlayerAppearance;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const color = appearance?.color ?? C[player];
  const avatarUri = appearance?.content.type === 'avatar'
    ? appearance.content.uri
    : null;

  useEffect(() => {
    setImageFailed(false);
  }, [avatarUri]);

  if (avatarUri !== null && !imageFailed) {
    return (
      <Image
        onError={() => setImageFailed(true)}
        resizeMode="cover"
        source={{ uri: avatarUri }}
        style={{
          width: size,
          height: size,
          borderRadius: size * 0.14,
        }}
      />
    );
  }

  if (appearance?.content.type === 'letter') {
    return (
      <Text
        allowFontScaling={false}
        style={{
          color,
          fontSize: size,
          fontWeight: '900',
          lineHeight: size,
          textAlign: 'center',
          width: size * 1.2,
        }}
      >
        {appearance.content.value}
      </Text>
    );
  }

  if (player === 'O') {
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: size * 0.18,
          borderColor: color,
        }}
      />
    );
  }

  const crossbar = (rotation: string) => (
    <View
      style={[
        styles.crossbar,
        {
          backgroundColor: color,
          width: size * 1.18,
          height: size * 0.19,
          borderRadius: size * 0.1,
          top: size * 0.405,
          left: -size * 0.09,
          transform: [{ rotate: rotation }],
        },
      ]}
    />
  );

  return (
    <View style={{ width: size, height: size }}>
      {crossbar('45deg')}
      {crossbar('-45deg')}
    </View>
  );
}

const styles = StyleSheet.create({
  crossbar: {
    position: 'absolute',
    backgroundColor: C.X,
  },
});
