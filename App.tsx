import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StatusBar, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Player, count, isMoving } from './src/engine';
import { GameController, ControllerState, TURN_DURATION_MS } from './src/game-controller';

const C = {
  bg: '#0C1330',
  cell: '#18224A',
  X: '#3D8BFF',
  O: '#FF4D62',
  ink: '#F4F6FF',
  mute: '#9AA5CE',
  warning: '#F6C453',
  critical: '#FF8A4C',
};

function Mark({ p, size }: { p: Player; size: number }) {
  if (p === 'O') return <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: size * 0.2, borderColor: C.O }} />;
  const bar = (r: string) => <View style={{ position: 'absolute', top: size * 0.4, width: size * 1.15, left: -size * 0.075, height: size * 0.2, borderRadius: size * 0.1, backgroundColor: C.X, transform: [{ rotate: r }] }} />;
  return <View style={{ width: size, height: size }}>{bar('45deg')}{bar('-45deg')}</View>;
}

function Pop({ children, pulse }: { children: React.ReactNode; pulse: boolean }) {
  const s = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    const a = Animated.spring(s, { toValue: pulse ? 1.15 : 1, friction: 5, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [pulse, s]);
  return <Animated.View style={{ transform: [{ scale: s }] }}>{children}</Animated.View>;
}

function PressureMeter({
  remainingMs,
  turnRevision,
}: {
  remainingMs: number;
  turnRevision: number;
}) {
  const progress = useRef(new Animated.Value(1)).current;
  const initializedTurn = useRef(turnRevision);
  const remainingAtTurnStart = useRef(remainingMs);
  if (initializedTurn.current !== turnRevision) {
    initializedTurn.current = turnRevision;
    remainingAtTurnStart.current = remainingMs;
  }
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
    const turnStartRemaining = remainingAtTurnStart.current;
    progress.setValue(Math.max(0, Math.min(1, turnStartRemaining / TURN_DURATION_MS)));
    const animation = Animated.timing(progress, {
      toValue: 0,
      duration: turnStartRemaining,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, turnRevision]);

  return (
    <View style={s.pressure} accessibilityLabel={`${seconds} seconds remaining; ${pressure} pressure`}>
      <View style={s.pressureLabels}>
        <Text style={[s.pressureText, { color }]}>{pressure}</Text>
        <Text style={[s.timerText, { color }]}>{seconds}s</Text>
      </View>
      <View style={s.pressureTrack} accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 14, now: seconds }}>
        <Animated.View style={[
          s.pressureFill,
          {
            backgroundColor: color,
            width: progress.interpolate({
              inputRange: [0, 1],
              outputRange: ['0%', '100%'],
            }),
          },
        ]} />
      </View>
    </View>
  );
}

export default function App() {
  const [controller] = useState(() => new GameController());
  const [state, setState] = useState<ControllerState>(() => controller.getState());
  const [hint, setHint] = useState('');
  useEffect(() => {
    const unsubscribe = controller.subscribe(setState);
    return unsubscribe;
  }, [controller]);
  const { width, height } = useWindowDimensions();
  const board = Math.min(width - 40, height * 0.52, 420);
  const cell = (board - 20) / 3;
  const g = state.game;
  const moving = isMoving(g.board);
  const over = g.winner !== null || g.draw;

  const press = (i: number) => {
    const beforeGame = controller.getState().game;
    controller.handleCellTap(i);
    if (controller.getState().game === beforeGame) return;
    setHint('');
    void (controller.getState().game.winner
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : Haptics.selectionAsync()).catch(() => {});
  };

  const status = hint || state.status;

  return (
    <View style={s.screen}>
      <StatusBar barStyle="light-content" />
      <Text style={s.title}><Text style={{ color: C.X }}>X</Text><Text style={{ color: C.O }}>O</Text></Text>
      <Text style={s.sub}>Three pieces. Make a line.</Text>
      <View style={[s.players, { width: board }]}>
        {(['X', 'O'] as const).map(p => (
          <View key={p} style={[s.player, !over && g.turn === p && { borderColor: C[p] }]}>
            <Mark p={p} size={22} />
            <View style={s.playerDetails}>
              <Text style={s.info}>{moving || over ? (g.winner === p ? 'Winner' : !over && g.turn === p ? 'Your turn' : moving ? 'All placed' : 'Waiting') : `${3 - count(g.board, p)} left`}</Text>
              {state.mode === '2p' && !over && g.turn === p && state.turnTimeRemainingMs !== null && (
                <PressureMeter
                  remainingMs={state.turnTimeRemainingMs}
                  turnRevision={state.turnRevision}
                />
              )}
            </View>
          </View>
        ))}
      </View>
      <Text accessibilityLiveRegion="polite" style={[s.status, g.winner && { color: C[g.winner] }]}>{status}</Text>
      <View style={[s.board, { width: board, height: board }]}>
        {g.board.map((p, i) => {
          const win = g.line?.includes(i) ?? false;
          return (
            <Pressable key={i} onPress={() => press(i)} accessibilityRole="button"
              accessibilityLabel={`Row ${Math.floor(i / 3) + 1}, column ${(i % 3) + 1}, ${p ?? 'empty'}`}
              style={({ pressed }) => [s.cell, { width: cell, height: cell },
                g.selected === i && { borderColor: C.ink }, win && g.winner && { borderColor: C[g.winner], backgroundColor: '#2A376E' },
                pressed && { opacity: 0.7 }]}>
              {p && <Pop pulse={win || g.selected === i}><Mark p={p} size={cell * 0.52} /></Pop>}
            </Pressable>
          );
        })}
      </View>
      <View style={s.actions}>
        <View style={s.modes}>
          {(['2p', 'barwood'] as const).map((mode) => (
            <Pressable
              key={mode}
              accessibilityRole="button"
              onPress={() => { controller.selectMode(mode); setHint(''); }}
              style={({ pressed }) => [
                s.modeButton,
                state.mode === mode && s.modeButtonActive,
                pressed && { opacity: 0.7 },
              ]}>
              <Text style={s.modeText}>{mode === '2p' ? '2 Players' : 'BARWOOD'}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable accessibilityRole="button" onPress={() => { controller.restart(); setHint(''); }}
          style={({ pressed }) => [s.button, over && { backgroundColor: C.ink }, pressed && { transform: [{ scale: 0.96 }] }]}>
          <Text style={[s.buttonText, over && { color: C.bg }]}>Restart game</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 14 },
  title: { fontSize: 56, fontWeight: '900', letterSpacing: -2 },
  sub: { color: C.mute, fontSize: 15, marginTop: -14 },
  players: { flexDirection: 'row', gap: 12 },
  player: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, borderWidth: 2, borderColor: C.cell },
  playerDetails: { flex: 1, minWidth: 0, gap: 4 },
  info: { color: C.ink, fontSize: 15, fontWeight: '600', flexShrink: 1 },
  pressure: { gap: 3 },
  pressureLabels: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pressureText: { fontSize: 11, fontWeight: '700' },
  timerText: { fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
  pressureTrack: { height: 4, borderRadius: 2, backgroundColor: '#303B65', overflow: 'hidden' },
  pressureFill: { height: '100%', borderRadius: 2 },
  status: { color: C.ink, fontSize: 18, fontWeight: '700' },
  board: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { borderRadius: 20, backgroundColor: C.cell, borderWidth: 3, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  actions: { alignItems: 'center', gap: 10 },
  modes: { flexDirection: 'row', gap: 8 },
  modeButton: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 18, borderWidth: 1, borderColor: C.mute },
  modeButtonActive: { backgroundColor: C.cell, borderColor: C.ink },
  modeText: { color: C.ink, fontSize: 14, fontWeight: '700' },
  button: { paddingVertical: 14, paddingHorizontal: 32, borderRadius: 28, borderWidth: 1, borderColor: C.mute },
  buttonText: { color: C.ink, fontSize: 16, fontWeight: '700' },
});
