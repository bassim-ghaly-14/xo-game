import { StyleSheet, View } from 'react-native';
import type { Player } from '../engine';
import { C } from './theme';

export function Mark({ player, size }: { player: Player; size: number }) {
  if (player === 'O') {
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: size * 0.18,
          borderColor: C.O,
        }}
      />
    );
  }

  const crossbar = (rotation: string) => (
    <View
      style={[
        styles.crossbar,
        {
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
