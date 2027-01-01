import { useEffect, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { GameMode } from '../game-controller';
import type { Player } from '../engine';
import {
  arePlayerColorsDistinct,
  BOARD_COLOR_PALETTE,
  getBarwoodAppearance,
  getPlayerAppearance,
  hasModeContrast,
  normalizeLetter,
  PIECE_COLOR_PALETTE,
  type GameCustomization,
  type PieceContent,
  type PlayerAppearance,
} from './appearance-model';
import { Mark } from './Mark';
import { C } from './theme';

interface CustomizationEditorProps {
  mode: GameMode;
  customization: GameCustomization;
  pendingAvatar: { player: Player; uri: string } | null;
  notice: string | null;
  avatarBusy: boolean;
  onChangeAppearance: (player: Player, appearance: PlayerAppearance) => void;
  onSelectBoardColor: (color: string) => void;
  onPickAvatar: (player: Player) => void;
  onConfirmAvatar: () => void;
  onCancelPendingAvatar: () => void;
  onRemoveAvatar: (player: Player) => void;
  onReset: () => void;
}

export function CustomizationEditor({
  mode,
  customization,
  pendingAvatar,
  notice,
  avatarBusy,
  onChangeAppearance,
  onSelectBoardColor,
  onPickAvatar,
  onConfirmAvatar,
  onCancelPendingAvatar,
  onRemoveAvatar,
  onReset,
}: CustomizationEditorProps) {
  const [selectedPlayer, setSelectedPlayer] = useState<Player>('X');
  const players: readonly Player[] = mode === '2p' ? ['X', 'O'] : ['X'];
  const appearance = getPlayerAppearance(customization, selectedPlayer);
  const barwoodAppearance = getBarwoodAppearance(customization.boardColor);
  const contrastAdequate = hasModeContrast(customization, mode);

  return (
    <View style={styles.container}>
      <View style={styles.sectionHeading}>
        <Text style={styles.eyebrow}>MAKE IT YOURS</Text>
        <Text style={styles.title}>Choose your look.</Text>
        <Text style={styles.subtitle}>
          Your pieces stay X and O in the game. These choices only change how they look.
        </Text>
      </View>

      <View style={styles.panel}>
        {mode === '2p' ? (
          <View style={styles.playerTabs}>
            {players.map((player) => (
              <Pressable
                key={player}
                accessibilityRole="button"
                accessibilityState={{ selected: selectedPlayer === player }}
                onPress={() => setSelectedPlayer(player)}
                style={[
                  styles.playerTab,
                  selectedPlayer === player && {
                    borderColor: getPlayerAppearance(customization, player).color,
                  },
                ]}
              >
                <Mark
                  player={player}
                  size={17}
                  appearance={getPlayerAppearance(customization, player)}
                />
                <Text style={styles.playerTabText}>PLAYER {player}</Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <View style={styles.humanLabel}>
            <Mark player="X" size={18} appearance={customization.playerX} />
            <Text style={styles.playerTabText}>YOUR PIECE · X</Text>
          </View>
        )}

        <Text style={styles.fieldLabel}>PIECE COLOR</Text>
        <View style={styles.palette}>
          {PIECE_COLOR_PALETTE.map(({ name, value }) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityLabel={`${name} piece color`}
              accessibilityState={{ selected: appearance.color === value }}
              onPress={() => onChangeAppearance(selectedPlayer, { ...appearance, color: value })}
              style={[
                styles.colorChoice,
                appearance.color === value && styles.colorChoiceSelected,
              ]}
            >
              <View style={[styles.swatch, { backgroundColor: value }]} />
            </Pressable>
          ))}
        </View>
        <Text style={styles.selectedColor}>
          {PIECE_COLOR_PALETTE.find(({ value }) => value === appearance.color)?.name}
        </Text>

        <Text style={styles.fieldLabel}>PIECE STYLE</Text>
        <View style={styles.styleChoices}>
          <StyleChoice
            label="SYMBOL"
            selected={appearance.content.type === 'symbol'}
            onPress={() => updateContent({ type: 'symbol', value: selectedPlayer })}
          >
            <Mark player={selectedPlayer} size={19} appearance={{
              ...appearance,
              content: { type: 'symbol', value: selectedPlayer },
            }} />
          </StyleChoice>
          <StyleChoice
            label="LETTER"
            selected={appearance.content.type === 'letter'}
            onPress={() => updateContent({
              type: 'letter',
              value: appearance.content.type === 'letter'
                ? appearance.content.value
                : selectedPlayer === 'X' ? 'A' : 'B',
            })}
          >
            <Text style={[styles.styleLetter, { color: appearance.color }]}>A</Text>
          </StyleChoice>
          <StyleChoice
            label="PHOTO"
            selected={appearance.content.type === 'avatar'}
            onPress={() => onPickAvatar(selectedPlayer)}
          >
            {appearance.content.type === 'avatar' ? (
              <Mark player={selectedPlayer} size={24} appearance={appearance} />
            ) : (
              <Text style={styles.photoGlyph}>＋</Text>
            )}
          </StyleChoice>
        </View>

        {appearance.content.type === 'letter' && (
          <LetterInput
            key={selectedPlayer}
            player={selectedPlayer}
            appearance={appearance}
            onChange={(content) => updateContent(content)}
          />
        )}
        {appearance.content.type === 'avatar' && (
          <View style={styles.avatarActions}>
            <Pressable
              accessibilityRole="button"
              disabled={avatarBusy}
              onPress={() => onPickAvatar(selectedPlayer)}
              style={[styles.secondaryButton, avatarBusy && styles.disabledButton]}
            >
              <Text style={styles.secondaryButtonText}>
                {avatarBusy ? 'OPENING PHOTOS…' : 'REPLACE PHOTO'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={avatarBusy}
              onPress={() => onRemoveAvatar(selectedPlayer)}
              style={styles.removeButton}
            >
              <Text style={styles.removeButtonText}>REMOVE</Text>
            </Pressable>
          </View>
        )}
        {pendingAvatar?.player === selectedPlayer && (
          <View style={styles.pendingPreview}>
            <View style={styles.pendingPreviewHeading}>
              <Mark
                player={selectedPlayer}
                size={42}
                appearance={{
                  ...appearance,
                  content: { type: 'avatar', uri: pendingAvatar.uri },
                }}
              />
              <View style={styles.pendingPreviewCopy}>
                <Text style={styles.pendingTitle}>PHOTO PREVIEW</Text>
                <Text style={styles.aiSubtitle}>Use this image as your piece?</Text>
              </View>
            </View>
            <View style={styles.pendingPreviewActions}>
              <Pressable
                accessibilityRole="button"
                disabled={avatarBusy}
                onPress={onConfirmAvatar}
                style={[styles.confirmPhotoButton, avatarBusy && styles.disabledButton]}
              >
                <Text style={styles.confirmPhotoText}>
                  {avatarBusy ? 'SAVING…' : 'USE THIS PHOTO'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={avatarBusy}
                onPress={onCancelPendingAvatar}
                style={styles.removeButton}
              >
                <Text style={styles.removeButtonText}>CANCEL</Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>

      {mode === 'barwood' && (
        <View style={styles.aiRow}>
          <Mark player="O" size={20} appearance={barwoodAppearance} />
          <View style={styles.aiCopy}>
            <Text style={styles.aiTitle}>BARWOOD · O</Text>
            <Text style={styles.aiSubtitle}>Computer appearance stays classic.</Text>
          </View>
          <Text style={styles.aiTag}>AI</Text>
        </View>
      )}

      {!arePlayerColorsDistinct(
        customization.playerX.color,
        mode === 'barwood' ? barwoodAppearance.color : customization.playerO.color,
      ) && (
        <Text style={styles.warning}>
          These piece colors are close. Choose colors with more contrast to tell the sides apart.
        </Text>
      )}
      {!contrastAdequate && (
        <Text style={styles.warning}>
          One or both pieces are hard to see on this board. Choose colors with stronger contrast.
        </Text>
      )}

      <View style={styles.panel}>
        <Text style={styles.fieldLabel}>BOARD COLOR</Text>
        <View style={styles.palette}>
          {BOARD_COLOR_PALETTE.map(({ name, value }) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityLabel={`${name} board color`}
              accessibilityState={{ selected: customization.boardColor === value }}
              onPress={() => onSelectBoardColor(value)}
              style={[
                styles.colorChoice,
                customization.boardColor === value && styles.colorChoiceSelected,
              ]}
            >
              <View style={[styles.swatch, { backgroundColor: value }]} />
            </Pressable>
          ))}
        </View>
        <Text style={styles.selectedColor}>
          {BOARD_COLOR_PALETTE.find(({ value }) => value === customization.boardColor)?.name}
        </Text>
        <Text style={styles.fieldLabel}>LIVE PREVIEW</Text>
        <BoardPreview customization={customization} mode={mode} />
      </View>

      {notice !== null && (
        <Text accessibilityLiveRegion="polite" style={styles.notice}>
          {notice}
        </Text>
      )}

      <Pressable
        accessibilityRole="button"
        onPress={onReset}
        style={styles.resetButton}
      >
        <Text style={styles.resetText}>RESET APPEARANCE</Text>
      </Pressable>
    </View>
  );

  function updateContent(content: PieceContent): void {
    onChangeAppearance(selectedPlayer, { ...appearance, content });
  }
}

function LetterInput({
  player,
  appearance,
  onChange,
}: {
  player: Player;
  appearance: PlayerAppearance;
  onChange: (content: PieceContent) => void;
}) {
  const selectedLetter = appearance.content.type === 'letter'
    ? appearance.content.value
    : '';
  const [draft, setDraft] = useState(selectedLetter);
  const [invalidEntry, setInvalidEntry] = useState(false);

  useEffect(() => {
    setDraft(selectedLetter);
    setInvalidEntry(false);
  }, [player, selectedLetter]);

  const handleChange = (value: string) => {
    const normalized = normalizeLetter(value);
    setDraft(normalized ?? '');
    setInvalidEntry(value.length > 0 && normalized === null);
    if (normalized !== null) onChange({ type: 'letter', value: normalized });
  };

  return (
    <View style={styles.letterRow}>
      <Text style={styles.letterLabel}>YOUR LETTER</Text>
      <TextInput
        accessibilityLabel={`Player ${player} custom letter`}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={1}
        onChangeText={handleChange}
        selectTextOnFocus
        style={[styles.letterInput, { color: appearance.color }]}
        value={draft}
      />
      {invalidEntry && <Text style={styles.letterError}>Use one letter, A–Z.</Text>}
    </View>
  );
}

function StyleChoice({
  label,
  selected,
  onPress,
  children,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.styleChoice, selected && styles.styleChoiceSelected]}
    >
      <View style={styles.stylePreview}>{children}</View>
      <Text style={styles.styleLabel}>{label}</Text>
    </Pressable>
  );
}

function BoardPreview({
  customization,
  mode,
}: {
  customization: GameCustomization;
  mode: GameMode;
}) {
  const opponentAppearance = mode === 'barwood'
    ? getBarwoodAppearance(customization.boardColor)
    : customization.playerO;
  const cells: (Player | null)[] = ['X', null, null, null, null, null, null, null, 'O'];

  return (
    <View
      accessible
      accessibilityLabel="Preview of both pieces on the selected board color"
      style={styles.previewBoard}
    >
      {cells.map((player, index) => (
        <View
          key={index}
          style={[
            styles.previewCell,
            { backgroundColor: customization.boardColor },
          ]}
        >
          {player !== null && (
            <Mark
              player={player}
              size={28}
              appearance={player === 'X' ? customization.playerX : opponentAppearance}
            />
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 16,
  },
  sectionHeading: {
    gap: 7,
    marginTop: 4,
  },
  eyebrow: {
    color: C.X,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2,
  },
  title: {
    color: C.ink,
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    color: C.mute,
    fontSize: 13,
    lineHeight: 19,
  },
  panel: {
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 16,
    backgroundColor: C.panel,
  },
  playerTabs: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 4,
  },
  playerTab: {
    flex: 1,
    minHeight: 45,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 11,
    backgroundColor: '#0E1734',
  },
  humanLabel: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 4,
  },
  playerTabText: {
    color: C.ink,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  fieldLabel: {
    color: C.dim,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  palette: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 1,
  },
  colorChoice: {
    width: 39,
    height: 39,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: 12,
  },
  colorChoiceSelected: {
    borderColor: C.ink,
  },
  swatch: {
    width: 24,
    height: 24,
    borderRadius: 8,
  },
  selectedColor: {
    color: C.mute,
    fontSize: 11,
    marginTop: -7,
  },
  styleChoices: {
    flexDirection: 'row',
    gap: 9,
  },
  styleChoice: {
    minWidth: 74,
    minHeight: 70,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    padding: 7,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 11,
    backgroundColor: '#0E1734',
  },
  styleChoiceSelected: {
    borderColor: C.X,
    backgroundColor: '#172348',
  },
  stylePreview: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  styleLetter: {
    fontSize: 27,
    fontWeight: '900',
    lineHeight: 30,
  },
  photoGlyph: {
    color: C.mute,
    fontSize: 26,
    lineHeight: 28,
  },
  styleLabel: {
    color: C.mute,
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  letterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  letterLabel: {
    flex: 1,
    color: C.mute,
    fontSize: 11,
    fontWeight: '700',
  },
  letterInput: {
    width: 54,
    height: 46,
    textAlign: 'center',
    fontSize: 24,
    fontWeight: '900',
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    backgroundColor: '#0E1734',
  },
  letterError: {
    color: C.O,
    fontSize: 10,
  },
  avatarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  pendingPreview: {
    gap: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 12,
    backgroundColor: '#0E1734',
  },
  pendingPreviewHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pendingPreviewCopy: {
    gap: 4,
  },
  pendingTitle: {
    color: C.ink,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  pendingPreviewActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  confirmPhotoButton: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 13,
    borderRadius: 9,
    backgroundColor: C.X,
  },
  confirmPhotoText: {
    color: '#06112B',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  secondaryButton: {
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 9,
  },
  secondaryButtonText: {
    color: C.ink,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  disabledButton: {
    opacity: 0.5,
  },
  removeButton: {
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  removeButtonText: {
    color: C.O,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  aiRow: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 14,
    backgroundColor: C.panel,
  },
  aiCopy: {
    flex: 1,
    gap: 3,
  },
  aiTitle: {
    color: C.ink,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  aiSubtitle: {
    color: C.mute,
    fontSize: 10,
  },
  aiTag: {
    color: C.O,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
  },
  warning: {
    color: C.warning,
    fontSize: 11,
    lineHeight: 16,
  },
  previewBoard: {
    alignSelf: 'center',
    width: 190,
    height: 190,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    padding: 5,
    borderRadius: 13,
    backgroundColor: '#0E1734',
  },
  previewCell: {
    width: 55,
    height: 55,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: C.border,
  },
  notice: {
    color: C.warning,
    fontSize: 11,
    lineHeight: 16,
  },
  resetButton: {
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetText: {
    color: C.mute,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
});
