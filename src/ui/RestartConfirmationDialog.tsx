import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { C } from './theme';

interface RestartConfirmationDialogProps {
  visible: boolean;
  reducedMotion: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function RestartConfirmationDialog({
  visible,
  reducedMotion,
  onCancel,
  onConfirm,
}: RestartConfirmationDialogProps) {
  return (
    <Modal
      animationType={reducedMotion ? 'none' : 'fade'}
      onRequestClose={onCancel}
      transparent
      visible={visible}
    >
      <SafeAreaProvider>
        <SafeAreaView style={styles.overlay}>
          <Pressable
            accessibilityLabel="Dismiss restart confirmation"
            onPress={onCancel}
            style={StyleSheet.absoluteFill}
          />
          <View
            accessibilityViewIsModal
            style={styles.dialog}
          >
            <View style={styles.dangerMark}>
              <Text style={styles.dangerGlyph}>!</Text>
            </View>
            <Text style={styles.title}>Restart Match?</Text>
            <Text style={styles.description}>
              Are you sure you want to restart this match? Your current progress will be lost.
            </Text>
            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                onPress={onCancel}
                style={({ pressed }) => [styles.cancelButton, pressed && styles.pressed]}
              >
                <Text style={styles.cancelText}>CANCEL</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityHint="Resets the current board and starts a new match"
                onPress={onConfirm}
                style={({ pressed }) => [styles.restartButton, pressed && styles.pressed]}
              >
                <Text style={styles.restartText}>RESTART</Text>
              </Pressable>
            </View>
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: C.overlay,
  },
  dialog: {
    width: '100%',
    maxWidth: 390,
    alignItems: 'center',
    padding: 24,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.panel,
  },
  dangerMark: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    backgroundColor: 'rgba(255,77,98,0.12)',
    marginBottom: 16,
  },
  dangerGlyph: {
    color: C.O,
    fontSize: 24,
    fontWeight: '800',
  },
  title: {
    color: C.ink,
    fontSize: 22,
    fontWeight: '800',
  },
  description: {
    color: C.mute,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 9,
    marginBottom: 23,
  },
  actions: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
  },
  cancelButton: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: '#0E1734',
  },
  restartButton: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: C.O,
  },
  cancelText: {
    color: C.ink,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  restartText: {
    color: '#250812',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1,
  },
  pressed: {
    opacity: 0.78,
  },
});
