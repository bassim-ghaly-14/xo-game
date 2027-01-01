import { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Player } from '../engine';
import { count, isMoving } from '../engine';
import type { ControllerState } from '../game-controller';
import { TURN_DURATION_MS } from '../game-controller';
import {
  getBarwoodAppearance,
  getPlayerAppearance,
  type GameCustomization,
  type PlayerAppearance,
} from './appearance-model';
import { normalizePlayerName, type PlayerNames } from './setup-model';
import { Mark } from './Mark';
import { C } from './theme';

interface GameBoardScreenProps {
  state: ControllerState;
  names: PlayerNames;
  customization: GameCustomization;
  reducedMotion: boolean;
  onCellTap: (index: number) => void;
  onChangeMode: () => void;
  onRestart: () => void;
}

function Pop({
  children,
  pulse,
  reducedMotion,
}: {
  children: React.ReactNode;
  pulse: boolean;
  reducedMotion: boolean;
}) {
  const scale = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    if (reducedMotion) {
      scale.setValue(1);
      return;
    }

    const animation = Animated.spring(scale, {
      toValue: pulse ? 1.12 : 1,
      speed: 20,
      bounciness: 5,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [pulse, reducedMotion, scale]);

  return <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>;
}

function PressureMeter({
  remainingMs,
  turnRevision,
  reducedMotion,
}: {
  remainingMs: number;
  turnRevision: number;
  reducedMotion: boolean;
}) {
  const progress = useRef(new Animated.Value(1)).current;
  const latestRemaining = useRef(remainingMs);
  latestRemaining.current = remainingMs;

  const seconds = Math.ceil(remainingMs / 1000);
  const pressure = seconds >= 10 ? 'Calm' : seconds >= 6 ? 'Warning' : seconds >= 3 ? 'Critical' : 'Extreme';
  const color = pressure === 'Calm'
    ? C.X
    : pressure === 'Warning'
      ? C.warning
      : pressure === 'Critical'
        ? C.critical
        : C.O;

  useEffect(() => {
    progress.stopAnimation();
    const turnStartRemaining = latestRemaining.current;
    progress.setValue(Math.max(0, Math.min(1, turnStartRemaining / TURN_DURATION_MS)));
    if (reducedMotion) return;

    const animation = Animated.timing(progress, {
      toValue: 0,
      duration: turnStartRemaining,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, reducedMotion, turnRevision]);

  const fillWidth = `${Math.max(0, Math.min(1, remainingMs / TURN_DURATION_MS)) * 100}%`;

  return (
    <View
      style={styles.pressure}
      accessibilityLabel={`${seconds} seconds remaining; ${pressure} pressure`}
    >
      <View style={styles.pressureLabels}>
        <Text style={[styles.pressureText, { color }]}>{pressure}</Text>
        <Text style={[styles.timerText, { color }]}>{seconds}s</Text>
      </View>
      <View
        style={styles.pressureTrack}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 14, now: seconds }}
      >
        {reducedMotion ? (
          <View style={[styles.pressureFill, { width: fillWidth, backgroundColor: color }]} />
        ) : (
          <Animated.View
            style={[
              styles.pressureFill,
              {
                backgroundColor: color,
                transform: [{
                  scaleX: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, 1],
                  }),
                }],
              },
            ]}
          />
        )}
      </View>
    </View>
  );
}

export function GameBoardScreen({
  state,
  names,
  customization,
  reducedMotion,
  onCellTap,
  onChangeMode,
  onRestart,
}: GameBoardScreenProps) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const contentWidth = Math.min(
    Math.max(0, width - insets.left - insets.right - 36),
    500,
  );
  const boardSize = Math.min(contentWidth, height * 0.6, 420);
  const cellSize = (boardSize - 20) / 3;
  const game = state.game;
  const mode = state.mode;
  const moving = isMoving(game.board);
  const over = game.winner !== null || game.draw;
  const playerName = (player: Player) =>
    mode === 'barwood' && player === 'O' ? 'BARWOOD' : normalizePlayerName(names[player]);
  const appearanceFor = (player: Player): PlayerAppearance =>
    mode === 'barwood' && player === 'O'
      ? getBarwoodAppearance(customization.boardColor)
      : getPlayerAppearance(customization, player);

  let status: string;
  if (game.winner !== null) {
    status = `${playerName(game.winner)} wins`;
  } else if (game.draw) {
    status = 'Draw: position repeated 3 times';
  } else if (state.lastTimedOutPlayer !== null) {
    status = `${playerName(state.lastTimedOutPlayer)} ran out of time. ${playerName(game.turn)}'s turn.`;
  } else if (state.aiThinking) {
    status = 'BARWOOD is thinking...';
  } else if (moving) {
    status = game.selected === null
      ? `${playerName(game.turn)}: pick a piece`
      : `${playerName(game.turn)}: move it to an empty cell`;
  } else {
    status = `${playerName(game.turn)}: place a piece`;
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" />
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.screenContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.content, { width: contentWidth }]}>
          <View style={styles.header}>
            <View style={styles.headerTitle}>
              <Text style={styles.brand}>
                <Text style={{ color: C.X }}>X</Text>
                <Text style={{ color: C.O }}>O</Text>
              </Text>
              <Text style={styles.modeLabel}>
                {mode === '2p' ? 'CLASSIC · 2 PLAYERS' : 'BARWOOD · VS COMPUTER'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Restart match"
              accessibilityHint="Opens a confirmation before clearing the current match"
              hitSlop={6}
              onPress={onRestart}
              style={({ pressed }) => [styles.restartIcon, pressed && styles.pressed]}
            >
              <Text style={styles.restartGlyph}>↻</Text>
            </Pressable>
          </View>

          <View style={styles.players}>
            {(['X', 'O'] as const).map((player) => {
              const active = !over && game.turn === player;
              const piecesLeft = 3 - count(game.board, player);
              const detail = over
                ? game.winner === player ? 'WINNER' : game.draw ? 'MATCH DRAW' : 'FINISHED'
                : active
                  ? moving ? 'YOUR MOVE' : 'YOUR TURN'
                  : 'WAITING';

              return (
                <View
                  key={player}
                  style={[
                    styles.playerCard,
                    active && { borderColor: appearanceFor(player).color },
                  ]}
                >
                  <Mark player={player} size={22} appearance={appearanceFor(player)} />
                  <View style={styles.playerDetails}>
                    <Text style={styles.playerName} numberOfLines={1}>
                      {playerName(player)}
                    </Text>
                    <Text style={styles.playerDetail}>{detail}</Text>
                    {mode === '2p' && active && state.turnTimeRemainingMs !== null && (
                      <PressureMeter
                        remainingMs={state.turnTimeRemainingMs}
                        turnRevision={state.turnRevision}
                        reducedMotion={reducedMotion}
                      />
                    )}
                    {!moving && !over && (
                      <Text style={styles.piecesLeft}>
                        {piecesLeft} {piecesLeft === 1 ? 'piece' : 'pieces'} left
                      </Text>
                    )}
                  </View>
                </View>
              );
            })}
          </View>

          <Text
            accessibilityLiveRegion="polite"
            style={[
              styles.status,
              game.winner !== null && { color: appearanceFor(game.winner).color },
              game.draw && styles.drawStatus,
            ]}
          >
            {status}
          </Text>

          <View style={[styles.board, { width: boardSize, height: boardSize }]}>
            {game.board.map((player, index) => {
              const winningCell = game.line?.includes(index) ?? false;
              const selectedCell = game.selected === index;

              return (
                <Pressable
                  key={index}
                  accessibilityRole="button"
                  accessibilityLabel={`Row ${Math.floor(index / 3) + 1}, column ${(index % 3) + 1}, ${player ?? 'empty'}`}
                  accessibilityState={{ selected: selectedCell, disabled: over || state.aiThinking }}
                  disabled={over || state.aiThinking}
                  onPress={() => onCellTap(index)}
                  style={({ pressed }) => [
                    styles.cell,
                    {
                      width: cellSize,
                      height: cellSize,
                      backgroundColor: customization.boardColor,
                    },
                    selectedCell && { borderColor: C.ink },
                    winningCell && game.winner !== null && {
                      borderColor: appearanceFor(game.winner).color,
                    },
                    pressed && styles.cellPressed,
                  ]}
                >
                  {player !== null && (
                    <Pop pulse={winningCell || selectedCell} reducedMotion={reducedMotion}>
                      <Mark
                        player={player}
                        size={cellSize * 0.5}
                        appearance={appearanceFor(player)}
                      />
                    </Pop>
                  )}
                </Pressable>
              );
            })}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Return to game setup to change mode"
            onPress={onChangeMode}
            style={({ pressed }) => [styles.changeMode, pressed && styles.pressed]}
          >
            <Text style={styles.changeModeText}>CHANGE MODE</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: C.bg,
  },
  screen: {
    flex: 1,
    backgroundColor: C.bg,
  },
  screenContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  content: {
    alignItems: 'center',
    gap: 14,
  },
  header: {
    width: '100%',
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    gap: 1,
  },
  brand: {
    color: C.ink,
    fontSize: 28,
    lineHeight: 31,
    fontWeight: '900',
    letterSpacing: -1,
  },
  modeLabel: {
    color: C.mute,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  restartIcon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,77,98,0.42)',
    backgroundColor: 'rgba(255,77,98,0.1)',
  },
  restartGlyph: {
    color: C.O,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '500',
  },
  players: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
  },
  playerCard: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.panel,
  },
  playerDetails: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  playerName: {
    color: C.ink,
    fontSize: 13,
    fontWeight: '800',
  },
  playerDetail: {
    color: C.dim,
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  piecesLeft: {
    color: C.mute,
    fontSize: 9,
  },
  pressure: {
    gap: 3,
    marginTop: 1,
  },
  pressureLabels: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pressureText: {
    fontSize: 10,
    fontWeight: '800',
  },
  timerText: {
    fontSize: 11,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  pressureTrack: {
    height: 4,
    overflow: 'hidden',
    borderRadius: 2,
    backgroundColor: '#303B65',
  },
  pressureFill: {
    height: '100%',
    width: '100%',
    borderRadius: 2,
  },
  status: {
    minHeight: 25,
    color: C.ink,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
    alignSelf: 'stretch',
  },
  drawStatus: {
    color: C.warning,
  },
  board: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  cell: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 19,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: C.cell,
  },
  cellPressed: {
    opacity: 0.72,
  },
  changeMode: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  changeModeText: {
    color: C.mute,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.6,
  },
  pressed: {
    opacity: 0.75,
  },
});
