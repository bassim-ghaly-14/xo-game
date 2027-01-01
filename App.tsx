import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Platform,
  StatusBar,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import type { ImagePickerAsset } from 'expo-image-picker';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { GameController, type ControllerState, type GameMode } from './src/game-controller';
import { AnimatedSplash } from './src/ui/AnimatedSplash';
import { GameBoardScreen } from './src/ui/GameBoardScreen';
import { GameSetupFlow } from './src/ui/GameSetupFlow';
import { RestartConfirmationDialog } from './src/ui/RestartConfirmationDialog';
import { isValidPlayerConfiguration, type PlayerNames, type SetupStage } from './src/ui/setup-model';
import {
  createDefaultCustomization,
  getPlayerAppearance,
  hasModeContrast,
  isValidCustomization,
  SUPPORTED_AVATAR_MIME_TYPES,
  type GameCustomization,
  type PieceContent,
  type PlayerAppearance,
  withPlayerAppearance,
} from './src/ui/appearance-model';
import {
  deleteStoredAvatar,
  getAvatarSourceSize,
  loadCustomization,
  saveCustomization,
  storeAvatar,
} from './src/ui/appearance-storage';
import { C } from './src/ui/theme';

type AppStage = 'splash' | SetupStage | 'game';

const MAX_AVATAR_BYTES = 8 * 1024 * 1024;
const MAX_WEB_AVATAR_BYTES = 700 * 1024;

interface PendingAvatar {
  player: 'X' | 'O';
  uri: string;
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppContent />
    </SafeAreaProvider>
  );
}

function AppContent() {
  const [controller] = useState(() => new GameController());
  const [gameState, setGameState] = useState<ControllerState>(() => controller.getState());
  const [stage, setStage] = useState<AppStage>('splash');
  const [selectedMode, setSelectedMode] = useState<GameMode>('2p');
  const [names, setNames] = useState<PlayerNames>({ X: 'Player 1', O: 'Player 2' });
  const [customization, setCustomization] = useState<GameCustomization>(createDefaultCustomization);
  const [customizationReady, setCustomizationReady] = useState(false);
  const [customizationNotice, setCustomizationNotice] = useState<string | null>(null);
  const [avatarBusyPlayer, setAvatarBusyPlayer] = useState<'X' | 'O' | null>(null);
  const [pendingAvatar, setPendingAvatar] = useState<PendingAvatar | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [restartVisible, setRestartVisible] = useState(false);
  const customizationEdited = useRef(false);
  const avatarBusy = useRef(false);
  const persistenceQueue = useRef<Promise<void>>(Promise.resolve());
  const persistenceRevision = useRef(0);
  const restartExecution = useRef(false);

  useEffect(() => {
    let active = true;
    void loadCustomization().then((result) => {
      if (!active) return;
      if (!customizationEdited.current) setCustomization(result.customization);
      if (result.warning !== null) setCustomizationNotice(result.warning);
      setCustomizationReady(true);
    }).catch(() => {
      if (!active) return;
      setCustomizationNotice('Saved appearance preferences could not be loaded. Defaults are available.');
      setCustomizationReady(true);
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!customizationReady) return;

    let active = true;
    const revision = ++persistenceRevision.current;
    const snapshot = customization;
    persistenceQueue.current = persistenceQueue.current
      .then(() => saveCustomization(snapshot))
      .then(() => {
        if (active && revision === persistenceRevision.current) {
          setCustomizationNotice((current) =>
            current === 'Appearance changes could not be saved on this device.'
              ? null
              : current,
          );
        }
      })
      .catch(() => {
        if (active && revision === persistenceRevision.current) {
          setCustomizationNotice('Appearance changes could not be saved on this device.');
        }
      });

    return () => {
      active = false;
    };
  }, [customization, customizationReady]);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active) setReducedMotion(enabled);
    }).catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReducedMotion,
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (stage !== 'game') return;
    return controller.subscribe(setGameState);
  }, [controller, stage]);

  const finishSplash = useCallback(() => setStage('mode'), []);

  const changeName = (player: 'X' | 'O', value: string) => {
    setNames((current) => ({ ...current, [player]: value }));
  };

  const continueSetup = () => {
    if (stage === 'mode') {
      setStage('players');
      return;
    }
    if (stage === 'players' && isValidPlayerConfiguration(selectedMode, names)) {
      setStage('appearance');
      return;
    }
    if (
      stage === 'appearance' &&
      pendingAvatar === null &&
      isValidCustomization(customization) &&
      hasModeContrast(customization, selectedMode)
    ) {
      setStage('preview');
    }
  };

  const goBackInSetup = () => {
    if (stage === 'appearance') void discardPendingAvatar();
    if (stage === 'preview') setStage('appearance');
    else if (stage === 'appearance') setStage('players');
    else if (stage === 'players') setStage('mode');
  };

  const startMatch = () => {
    if (
      !isValidPlayerConfiguration(selectedMode, names) ||
      pendingAvatar !== null ||
      !isValidCustomization(customization) ||
      !hasModeContrast(customization, selectedMode)
    ) return;
    controller.selectMode(selectedMode);
    setGameState(controller.getState());
    setStage('game');
  };

  const changeAppearance = (player: 'X' | 'O', appearance: PlayerAppearance) => {
    customizationEdited.current = true;
    setCustomization((current) => player === 'X'
      ? { ...current, playerX: appearance }
      : { ...current, playerO: appearance });
    setCustomizationNotice(null);
  };

  const changePieceContent = (player: 'X' | 'O', content: PieceContent) => {
    customizationEdited.current = true;
    setCustomization((current) => withPlayerAppearance(
      current,
      player,
      { ...getPlayerAppearance(current, player), content },
    ));
    setCustomizationNotice(null);
  };

  const changeBoardColor = (boardColor: string) => {
    customizationEdited.current = true;
    setCustomization((current) => ({ ...current, boardColor }));
    setCustomizationNotice(null);
  };

  const handlePickAvatar = async (player: 'X' | 'O') => {
    if (avatarBusy.current) return;
    avatarBusy.current = true;
    setAvatarBusyPlayer(player);
    setCustomizationNotice(null);

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        base64: Platform.OS === 'web',
      });
      if (result.canceled) return;

      const asset = result.assets[0];
      if (asset === undefined) {
        setCustomizationNotice('No image was returned. Please choose another photo.');
        return;
      }

      const mimeType = getAvatarMimeType(asset);
      if (mimeType === null) {
        setCustomizationNotice('Choose a JPEG, PNG, or WebP image.');
        return;
      }
      if (asset.width <= 0 || asset.height <= 0) {
        setCustomizationNotice('The selected file is not a readable image.');
        return;
      }

      const byteLimit = Platform.OS === 'web' ? MAX_WEB_AVATAR_BYTES : MAX_AVATAR_BYTES;
      const base64 = asset.base64 ?? null;
      const imageSize = asset.fileSize ?? await getAvatarSourceSize(asset.uri, base64);
      if (imageSize <= 0) {
        setCustomizationNotice('The selected file is empty or unavailable.');
        return;
      }
      if (imageSize > byteLimit) {
        setCustomizationNotice(
          Platform.OS === 'web'
            ? 'Choose an image smaller than 700 KB for browser storage.'
            : 'Choose an image smaller than 8 MB.',
        );
        return;
      }

      const uri = await storeAvatar(asset.uri, mimeType, player, base64);
      const previousPending = pendingAvatar;
      setPendingAvatar({ player, uri });
      if (previousPending !== null && previousPending.uri !== uri) {
        try {
          await deleteStoredAvatar(previousPending.uri);
        } catch {
          setCustomizationNotice('The new photo preview is ready, but the previous preview file could not be removed.');
        }
      }
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      setCustomizationNotice(`Photo selection failed.${detail}`);
    } finally {
      avatarBusy.current = false;
      setAvatarBusyPlayer(null);
    }
  };

  const confirmAvatar = async () => {
    const pending = pendingAvatar;
    if (pending === null || avatarBusy.current) return;

    avatarBusy.current = true;
    setAvatarBusyPlayer(pending.player);
    setCustomizationNotice(null);
    const previous = getPlayerAppearance(customization, pending.player);

    try {
      changePieceContent(pending.player, { type: 'avatar', uri: pending.uri });
      setPendingAvatar(null);

      if (
        previous.content.type === 'avatar' &&
        previous.content.uri !== pending.uri
      ) {
        try {
          await deleteStoredAvatar(previous.content.uri);
        } catch {
          setCustomizationNotice('The new photo is saved, but the previous photo could not be removed.');
        }
      }
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      setCustomizationNotice(`The photo could not be saved.${detail}`);
    } finally {
      avatarBusy.current = false;
      setAvatarBusyPlayer(null);
    }
  };

  const discardPendingAvatar = async () => {
    const pending = pendingAvatar;
    setPendingAvatar(null);
    if (pending === null) return;
    try {
      await deleteStoredAvatar(pending.uri);
    } catch {
      setCustomizationNotice('The photo preview was cancelled, but its saved file could not be deleted.');
    }
  };

  const removeAvatar = async (player: 'X' | 'O') => {
    const appearance = getPlayerAppearance(customization, player);
    if (appearance.content.type !== 'avatar') return;

    changePieceContent(player, { type: 'symbol', value: player });
    try {
      await deleteStoredAvatar(appearance.content.uri);
    } catch {
      setCustomizationNotice('The photo was removed from your piece, but its saved file could not be deleted.');
    }
  };

  const resetCustomization = async () => {
    const avatarUris = new Set(
      [customization.playerX, customization.playerO]
        .flatMap((appearance) => appearance.content.type === 'avatar'
          ? [appearance.content.uri]
          : []),
    );
    if (pendingAvatar !== null) avatarUris.add(pendingAvatar.uri);
    customizationEdited.current = true;
    setCustomization(createDefaultCustomization());
    setPendingAvatar(null);
    setCustomizationNotice(null);

    for (const uri of avatarUris) {
      try {
        await deleteStoredAvatar(uri);
      } catch {
        setCustomizationNotice('Defaults were restored, but a saved photo file could not be deleted.');
      }
    }
  };

  const openRestart = () => {
    restartExecution.current = false;
    setRestartVisible(true);
  };

  const cancelRestart = () => setRestartVisible(false);

  const confirmRestart = () => {
    if (!restartVisible || restartExecution.current) return;
    restartExecution.current = true;
    controller.restart();
    setGameState(controller.getState());
    setRestartVisible(false);
  };

  const handleCellTap = (index: number) => {
    const before = controller.getState().game;
    controller.handleCellTap(index);
    const after = controller.getState();
    if (after.game === before) return;

    setGameState(after);
    void (after.game.winner !== null
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : Haptics.selectionAsync()).catch(() => undefined);
  };

  if (stage === 'splash') {
    return <AnimatedSplash reducedMotion={reducedMotion} onFinish={finishSplash} />;
  }

  if (stage === 'game') {
    return (
      <>
        <GameBoardScreen
          state={gameState}
          names={names}
          customization={customization}
          reducedMotion={reducedMotion}
          onCellTap={handleCellTap}
          onChangeMode={() => setStage('mode')}
          onRestart={openRestart}
        />
        <RestartConfirmationDialog
          visible={restartVisible}
          reducedMotion={reducedMotion}
          onCancel={cancelRestart}
          onConfirm={confirmRestart}
        />
      </>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar barStyle="light-content" />
      <GameSetupFlow
        stage={stage}
        mode={selectedMode}
        names={names}
        customization={customization}
        reducedMotion={reducedMotion}
        customizationNotice={customizationNotice}
        avatarBusyPlayer={avatarBusyPlayer}
        pendingAvatar={pendingAvatar}
        onSelectMode={setSelectedMode}
        onChangeName={changeName}
        onChangeAppearance={changeAppearance}
        onSelectBoardColor={changeBoardColor}
        onPickAvatar={(player) => { void handlePickAvatar(player); }}
        onConfirmAvatar={() => { void confirmAvatar(); }}
        onCancelPendingAvatar={() => { void discardPendingAvatar(); }}
        onRemoveAvatar={(player) => { void removeAvatar(player); }}
        onResetCustomization={() => { void resetCustomization(); }}
        onContinue={continueSetup}
        onBack={goBackInSetup}
        onStart={startMatch}
      />
    </SafeAreaView>
  );
}

function getAvatarMimeType(asset: ImagePickerAsset): string | null {
  if (asset.mimeType !== null && asset.mimeType !== undefined) {
    return SUPPORTED_AVATAR_MIME_TYPES.find((mimeType) => mimeType === asset.mimeType) ?? null;
  }

  const extension = asset.fileName?.split('.').pop()?.toLowerCase();
  const mimeType = extension === 'jpg' || extension === 'jpeg'
    ? 'image/jpeg'
    : extension === 'png'
      ? 'image/png'
      : extension === 'webp' ? 'image/webp' : null;
  return mimeType !== null && SUPPORTED_AVATAR_MIME_TYPES.includes(mimeType)
    ? mimeType
    : null;
}
