import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  StatusBar,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameController, type ControllerState, type GameMode } from './src/game-controller';
import { AnimatedSplash } from './src/ui/AnimatedSplash';
import { GameBoardScreen } from './src/ui/GameBoardScreen';
import { GameSetupFlow } from './src/ui/GameSetupFlow';
import { RestartConfirmationDialog } from './src/ui/RestartConfirmationDialog';
import { isValidPlayerConfiguration, type PlayerNames, type SetupStage } from './src/ui/setup-model';
import { C } from './src/ui/theme';

type AppStage = 'splash' | SetupStage | 'game';

export default function App() {
  const [controller] = useState(() => new GameController());
  const [gameState, setGameState] = useState<ControllerState>(() => controller.getState());
  const [stage, setStage] = useState<AppStage>('splash');
  const [selectedMode, setSelectedMode] = useState<GameMode>('2p');
  const [names, setNames] = useState<PlayerNames>({ X: 'Player 1', O: 'Player 2' });
  const [reducedMotion, setReducedMotion] = useState(false);
  const [restartVisible, setRestartVisible] = useState(false);
  const restartExecution = useRef(false);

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
      setStage('preview');
    }
  };

  const goBackInSetup = () => {
    if (stage === 'preview') setStage('players');
    else if (stage === 'players') setStage('mode');
  };

  const startMatch = () => {
    if (!isValidPlayerConfiguration(selectedMode, names)) return;
    controller.selectMode(selectedMode);
    setGameState(controller.getState());
    setStage('game');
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
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar barStyle="light-content" />
      <GameSetupFlow
        stage={stage}
        mode={selectedMode}
        names={names}
        reducedMotion={reducedMotion}
        onSelectMode={setSelectedMode}
        onChangeName={changeName}
        onContinue={continueSetup}
        onBack={goBackInSetup}
        onStart={startMatch}
      />
    </View>
  );
}
