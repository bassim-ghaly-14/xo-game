import { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { GameMode } from '../game-controller';
import type { Player } from '../engine';
import {
  getBarwoodAppearance,
  getPlayerAppearance,
  hasModeContrast,
  isValidCustomization,
  type GameCustomization,
  type PlayerAppearance,
} from './appearance-model';
import { CustomizationEditor } from './CustomizationEditor';
import { Mark } from './Mark';
import {
  isValidPlayerConfiguration,
  normalizePlayerName,
  type PlayerNames,
  type SetupStage,
} from './setup-model';
import { C } from './theme';

interface GameSetupFlowProps {
  stage: SetupStage;
  mode: GameMode;
  names: PlayerNames;
  customization: GameCustomization;
  pendingAvatar: { player: Player; uri: string } | null;
  reducedMotion: boolean;
  customizationNotice: string | null;
  avatarBusyPlayer: Player | null;
  onSelectMode: (mode: GameMode) => void;
  onChangeName: (player: Player, value: string) => void;
  onChangeAppearance: (player: Player, appearance: PlayerAppearance) => void;
  onSelectBoardColor: (color: string) => void;
  onPickAvatar: (player: Player) => void;
  onConfirmAvatar: () => void;
  onCancelPendingAvatar: () => void;
  onRemoveAvatar: (player: Player) => void;
  onResetCustomization: () => void;
  onContinue: () => void;
  onBack: () => void;
  onStart: () => void;
}

const MODES: {
  mode: GameMode;
  title: string;
  opponent: string;
  description: string;
  accent: string;
}[] = [
  {
    mode: '2p',
    title: '2 Players',
    opponent: 'PLAYER VS PLAYER',
    description: 'Take turns on the same board. Every move counts.',
    accent: C.X,
  },
  {
    mode: 'barwood',
    title: 'BARWOOD',
    opponent: 'PLAYER VS COMPUTER',
    description: "Challenge the game's built-in computer opponent.",
    accent: C.O,
  },
];

function ModeCard({
  mode,
  title,
  opponent,
  description,
  accent,
  selected,
  reducedMotion,
  onPress,
}: {
  mode: GameMode;
  title: string;
  opponent: string;
  description: string;
  accent: string;
  selected: boolean;
  reducedMotion: boolean;
  onPress: () => void;
}) {
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reducedMotion) {
      scale.setValue(1);
      return;
    }

    const animation = Animated.spring(scale, {
      toValue: selected ? 1.015 : 1,
      speed: 24,
      bounciness: 3,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [reducedMotion, scale, selected]);

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={`${title}, ${opponent}`}
        onPress={onPress}
        style={({ pressed }) => [
          styles.modeCard,
          selected && { borderColor: accent, backgroundColor: '#192448' },
          pressed && styles.pressed,
        ]}
      >
        <View style={styles.modeHeading}>
          <View style={[styles.modeGlyph, { borderColor: accent }]}>
            {mode === '2p'
              ? <Mark player="X" size={20} />
              : <Mark player="O" size={20} />}
          </View>
          <View style={styles.modeCopy}>
            <Text style={styles.cardTitle}>{title}</Text>
            <Text style={[styles.eyebrow, { color: accent }]}>{opponent}</Text>
          </View>
          <View style={[styles.radio, selected && { borderColor: accent }]}>
            {selected && <View style={[styles.radioDot, { backgroundColor: accent }]} />}
          </View>
        </View>
        <Text style={styles.cardDescription}>{description}</Text>
      </Pressable>
    </Animated.View>
  );
}

function PlayerNameField({
  player,
  name,
  appearance,
  onChange,
}: {
  player: Player;
  name: string;
  appearance: PlayerAppearance;
  onChange: (value: string) => void;
}) {
  return (
    <View style={styles.nameField}>
      <View style={[styles.nameMark, { borderColor: appearance.color }]}>
        <Mark player={player} size={19} appearance={appearance} />
      </View>
      <View style={styles.inputColumn}>
        <Text style={styles.fieldLabel}>PLAYER {player}</Text>
        <TextInput
          accessibilityLabel={`Player ${player} name`}
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={20}
          onChangeText={onChange}
          placeholder={`Player ${player === 'X' ? '1' : '2'}`}
          placeholderTextColor={C.dim}
          returnKeyType="done"
          style={styles.input}
          value={name}
        />
      </View>
    </View>
  );
}

export function GameSetupFlow({
  stage,
  mode,
  names,
  customization,
  pendingAvatar,
  reducedMotion,
  customizationNotice,
  avatarBusyPlayer,
  onSelectMode,
  onChangeName,
  onChangeAppearance,
  onSelectBoardColor,
  onPickAvatar,
  onConfirmAvatar,
  onCancelPendingAvatar,
  onRemoveAvatar,
  onResetCustomization,
  onContinue,
  onBack,
  onStart,
}: GameSetupFlowProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const availableWidth = width - insets.left - insets.right;
  const reveal = useRef(new Animated.Value(1)).current;
  const validConfiguration = isValidPlayerConfiguration(mode, names);
  const validCustomization = isValidCustomization(customization) &&
    hasModeContrast(customization, mode);
  const stageNumber = stage === 'mode'
    ? 1
    : stage === 'players'
      ? 2
      : stage === 'appearance' ? 3 : 4;

  useEffect(() => {
    reveal.stopAnimation();
    if (reducedMotion) {
      reveal.setValue(1);
      return;
    }
    reveal.setValue(0);
    const animation = Animated.timing(reveal, {
      toValue: 1,
      duration: 230,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [reducedMotion, reveal, stage]);

  const displayName = (player: Player) =>
    normalizePlayerName(names[player]) || `Player ${player === 'X' ? '1' : '2'}`;

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
    >
      <Animated.View
        style={[
          styles.content,
          { width: Math.min(Math.max(0, availableWidth - 36), 500) },
          {
            opacity: reveal,
            transform: [{
              translateY: reveal.interpolate({
                inputRange: [0, 1],
                outputRange: [12, 0],
              }),
            }],
          },
        ]}
      >
        <View style={styles.topline}>
          <Text style={styles.brand}>
            <Text style={{ color: C.X }}>X</Text>
            <Text style={{ color: C.O }}>O</Text>
            <Text style={styles.brandSuffix}> / MATCH SETUP</Text>
          </Text>
          <Text style={styles.stepCount}>0{stageNumber} / 04</Text>
        </View>

        <View style={styles.progressTrack} accessibilityLabel={`Setup step ${stageNumber} of 4`}>
          {[1, 2, 3, 4].map((step) => (
            <View
              key={step}
              style={[
                styles.progressSegment,
                step <= stageNumber && styles.progressSegmentActive,
              ]}
            />
          ))}
        </View>

        {customizationNotice !== null && stage !== 'appearance' && (
          <Text accessibilityLiveRegion="polite" style={styles.validation}>
            {customizationNotice}
          </Text>
        )}

        {stage === 'mode' && (
          <>
            <View style={styles.heading}>
              <Text style={styles.eyebrow}>CHOOSE YOUR MATCH</Text>
              <Text style={styles.title}>How do you want to play?</Text>
              <Text style={styles.subtitle}>Pick a mode to set up your next challenge.</Text>
            </View>
            <View style={styles.cards}>
              {MODES.map((item) => (
                <ModeCard
                  key={item.mode}
                  {...item}
                  selected={mode === item.mode}
                  reducedMotion={reducedMotion}
                  onPress={() => onSelectMode(item.mode)}
                />
              ))}
            </View>
            <PrimaryButton label="CONTINUE" onPress={onContinue} />
          </>
        )}

        {stage === 'players' && (
          <>
            <BackButton onPress={onBack} />
            <View style={styles.heading}>
              <Text style={styles.eyebrow}>PLAYER DETAILS</Text>
              <Text style={styles.title}>Who's playing?</Text>
              <Text style={styles.subtitle}>
                {mode === '2p'
                  ? 'Add names for both sides. X takes the first turn.'
                  : 'Choose your name. BARWOOD plays as O.'}
              </Text>
            </View>
            <View style={styles.formCard}>
              <PlayerNameField
                player="X"
                name={names.X}
                appearance={customization.playerX}
                onChange={(value) => onChangeName('X', value)}
              />
              {mode === '2p' ? (
                <PlayerNameField
                  player="O"
                  name={names.O}
                  appearance={customization.playerO}
                  onChange={(value) => onChangeName('O', value)}
                />
              ) : (
                <View style={styles.opponentRow}>
                  <View
                    style={[
                      styles.nameMark,
                      { borderColor: getBarwoodAppearance(customization.boardColor).color },
                    ]}
                  >
                    <Mark
                      player="O"
                      size={19}
                      appearance={getBarwoodAppearance(customization.boardColor)}
                    />
                  </View>
                  <View>
                    <Text style={styles.fieldLabel}>COMPUTER OPPONENT</Text>
                    <Text style={styles.computerName}>BARWOOD</Text>
                  </View>
                  <Text style={styles.aiTag}>AI</Text>
                </View>
              )}
            </View>
            {!validConfiguration && (
              <Text style={styles.validation}>
                {mode === '2p'
                  ? 'Enter a name for each player. Names must be different.'
                  : 'Enter a name for the human player.'}
              </Text>
            )}
            <PrimaryButton
              disabled={!validConfiguration}
              label="CUSTOMIZE LOOK"
              onPress={onContinue}
            />
          </>
        )}

        {stage === 'appearance' && (
          <>
            <BackButton
              disabled={avatarBusyPlayer !== null}
              onPress={onBack}
            />
            <CustomizationEditor
              mode={mode}
              customization={customization}
              pendingAvatar={pendingAvatar}
              notice={customizationNotice}
              avatarBusy={avatarBusyPlayer !== null}
              onChangeAppearance={onChangeAppearance}
              onSelectBoardColor={onSelectBoardColor}
              onPickAvatar={onPickAvatar}
              onConfirmAvatar={onConfirmAvatar}
              onCancelPendingAvatar={onCancelPendingAvatar}
              onRemoveAvatar={onRemoveAvatar}
              onReset={onResetCustomization}
            />
            {!validCustomization && (
              <Text style={styles.validation}>
                Choose supported colors and valid piece content before continuing.
              </Text>
            )}
            <PrimaryButton
              disabled={
                !validCustomization ||
                pendingAvatar !== null ||
                avatarBusyPlayer !== null
              }
              label="REVIEW MATCH"
              onPress={onContinue}
            />
          </>
        )}

        {stage === 'preview' && (
          <>
            <BackButton onPress={onBack} />
            <View style={styles.heading}>
              <Text style={styles.eyebrow}>MATCH PREVIEW</Text>
              <Text style={styles.title}>Ready to play.</Text>
              <Text style={styles.subtitle}>Check the match, then start playing.</Text>
            </View>
            <View style={styles.previewCard}>
              <View style={styles.previewMode}>
                <Text style={styles.fieldLabel}>MODE</Text>
                <Text style={styles.previewModeName}>{mode === '2p' ? '2 Players' : 'BARWOOD'}</Text>
                <Text style={styles.cardDescription}>
                  {mode === '2p' ? 'Player vs Player' : 'Player vs Computer'}
                </Text>
              </View>
              <View style={styles.divider} />
              <PreviewPlayer
                player="X"
                name={displayName('X')}
                detail={mode === '2p' ? 'PLAYER 1 · FIRST TURN' : 'YOU · FIRST TURN'}
                appearance={customization.playerX}
              />
              <PreviewPlayer
                player="O"
                name={mode === '2p' ? displayName('O') : 'BARWOOD'}
                detail={mode === '2p' ? 'PLAYER 2' : 'COMPUTER OPPONENT'}
                computer={mode === 'barwood'}
                appearance={mode === 'barwood'
                  ? getBarwoodAppearance(customization.boardColor)
                  : customization.playerO}
              />
            </View>
            {!validConfiguration && (
              <Text style={styles.validation}>Finish player details before starting.</Text>
            )}
            <PrimaryButton
              disabled={!validConfiguration || !validCustomization}
              label="START GAME"
              onPress={onStart}
            />
          </>
        )}
      </Animated.View>
    </ScrollView>
  );
}

function PreviewPlayer({
  player,
  name,
  detail,
  computer = false,
  appearance,
}: {
  player: Player;
  name: string;
  detail: string;
  computer?: boolean;
  appearance: PlayerAppearance;
}) {
  return (
    <View style={styles.previewPlayer}>
      <View style={[styles.previewMark, { borderColor: appearance.color }]}>
        <Mark player={player} size={25} appearance={appearance} />
      </View>
      <View style={styles.previewNameColumn}>
        <Text style={styles.previewName} numberOfLines={1}>{name}</Text>
        <Text style={styles.fieldLabel}>{detail}</Text>
      </View>
      {computer && <Text style={styles.aiTag}>AI</Text>}
    </View>
  );
}

function BackButton({
  onPress,
  disabled = false,
}: {
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Go back one setup step"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.backButton,
        disabled && styles.backDisabled,
        pressed && !disabled && styles.pressed,
      ]}
    >
      <Text style={styles.backArrow}>‹</Text>
      <Text style={styles.backLabel}>BACK</Text>
    </Pressable>
  );
}

function PrimaryButton({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primaryButton,
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.pressed,
      ]}
    >
      <Text style={[styles.primaryText, disabled && styles.disabledText]}>{label}</Text>
      <Text style={[styles.primaryArrow, disabled && styles.disabledText]}>→</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: C.bg,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingTop: 26,
    paddingBottom: 36,
  },
  content: {
    gap: 22,
  },
  topline: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brand: {
    color: C.ink,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1,
  },
  brandSuffix: {
    color: C.mute,
    fontSize: 10,
    letterSpacing: 1.3,
  },
  stepCount: {
    color: C.dim,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  progressTrack: {
    flexDirection: 'row',
    gap: 6,
  },
  progressSegment: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: C.border,
  },
  progressSegmentActive: {
    backgroundColor: C.X,
  },
  heading: {
    gap: 8,
    marginTop: 8,
  },
  eyebrow: {
    color: C.X,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2,
  },
  title: {
    color: C.ink,
    fontSize: 29,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    color: C.mute,
    fontSize: 14,
    lineHeight: 21,
  },
  cards: {
    gap: 12,
  },
  modeCard: {
    padding: 18,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 18,
    backgroundColor: C.panel,
    gap: 12,
  },
  modeHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  modeGlyph: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 13,
    backgroundColor: '#0E1734',
  },
  modeCopy: {
    flex: 1,
    gap: 4,
  },
  cardTitle: {
    color: C.ink,
    fontSize: 18,
    fontWeight: '800',
  },
  cardDescription: {
    color: C.mute,
    fontSize: 13,
    lineHeight: 19,
  },
  radio: {
    width: 19,
    height: 19,
    borderWidth: 1.5,
    borderColor: C.dim,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  primaryButton: {
    minHeight: 54,
    paddingHorizontal: 20,
    borderRadius: 15,
    backgroundColor: C.X,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  primaryText: {
    color: '#06112B',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  primaryArrow: {
    color: '#06112B',
    fontSize: 20,
    fontWeight: '700',
  },
  buttonDisabled: {
    backgroundColor: C.border,
  },
  disabledText: {
    color: C.dim,
  },
  pressed: {
    opacity: 0.78,
  },
  backButton: {
    minHeight: 38,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: -16,
  },
  backDisabled: {
    opacity: 0.5,
  },
  backArrow: {
    color: C.mute,
    fontSize: 26,
    lineHeight: 28,
  },
  backLabel: {
    color: C.mute,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.3,
  },
  formCard: {
    paddingHorizontal: 17,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.panel,
  },
  nameField: {
    minHeight: 84,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  nameMark: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 13,
    backgroundColor: '#0E1734',
  },
  inputColumn: {
    flex: 1,
    gap: 3,
  },
  fieldLabel: {
    color: C.dim,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  input: {
    paddingVertical: 5,
    color: C.ink,
    fontSize: 17,
    fontWeight: '700',
  },
  opponentRow: {
    minHeight: 84,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  computerName: {
    color: C.ink,
    fontSize: 16,
    fontWeight: '800',
    marginTop: 4,
  },
  aiTag: {
    overflow: 'hidden',
    color: C.O,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: 'rgba(255,77,98,0.12)',
  },
  validation: {
    color: C.O,
    fontSize: 12,
    marginTop: -12,
  },
  previewCard: {
    padding: 18,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.panel,
    gap: 16,
  },
  previewMode: {
    gap: 5,
  },
  previewModeName: {
    color: C.ink,
    fontSize: 20,
    fontWeight: '800',
  },
  divider: {
    height: 1,
    backgroundColor: C.border,
  },
  previewPlayer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  previewMark: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 14,
    backgroundColor: '#0E1734',
  },
  previewNameColumn: {
    flex: 1,
    gap: 4,
  },
  previewName: {
    color: C.ink,
    fontSize: 16,
    fontWeight: '800',
  },
});
