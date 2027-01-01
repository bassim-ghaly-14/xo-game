# XO — Three-Piece Tic-Tac-Toe

Offline two-players tic-tac-toe with three pieces each. Player-One starts. Place three pieces, then move one of his pieces to any empty cell per turn. Three in a H/V line or cross line wins. A position repeated three times (same player to move) is a draw.

Two Players mode gives each turn 14 seconds; running out of time forfeits that turn to the opponent without ending the match. BARWOOD mode is unchanged.

On launch, an animated XO intro leads into a four-step setup for mode selection, player names, appearance customization, and match preview. Players can choose piece colors and classic symbols, single-letter marks, or gallery photos, plus a board color. Appearance preferences are saved locally; BARWOOD keeps a controlled O appearance and the game rules and AI remain unchanged. Restarting a match requires confirmation.

The interface supports portrait and landscape layouts, keeps board cells square, and scrolls on short screens so controls remain reachable.

Stack: Expo, React Native, strict TypeScript. Logic: `src/engine.ts`; UI: `App.tsx`; tests: `tests/`.

## Tech Stack

* [Expo](https://expo.dev) (~58)
* [React Native](https://reactnative.dev) (0.88)
* [TypeScript](https://www.typescriptlang.org) (strict)
* [npm](https://docs.npmjs.com)
* [EAS Build](https://docs.expo.dev/build/introduction/) for Android APK releases

## Local Development

Requires Node LTS.

```bash
npm install
npx expo start        # scan the QR code with your phone (Expo Go)
npm test
npm run typecheck
```

## Android APK (manual build)

Build an installable Android APK locally with Expo EAS:

```bash
npx expo login
npx eas build -p android --profile preview
```

The `preview` profile is configured to produce an APK (`buildType: "apk"`). Download the APK from the link EAS prints or from [expo.dev](https://expo.dev/).

Needs a free Expo account. Android package ID: `com.belly.xo`.

## Automated Releases

Pushing to the default branch (`master`) triggers [GitHub Actions](https://github.com/bassim-ghaly-14/xo-game/actions), which:

1. Validates the code (checkout, dependency install, TypeScript check, unit tests, Expo config validation).
2. Builds an Android APK through Expo EAS Build (`preview` profile, `buildType: apk`).
3. Waits for the remote EAS build to finish.
4. Downloads the resulting APK.
5. Publishes a new [GitHub Release](https://github.com/bassim-ghaly-14/xo-game/releases) with the APK attached.

### How to install the latest APK

1. Go to the [Releases page](https://github.com/bassim-ghaly-14/xo-game/releases).
2. Download the `XO.apk` asset from the latest release.
3. Transfer `XO.apk` to your Android device and open it to install (enable "Install unknown apps" for your browser/file manager if required).

### Required secret

The workflow authenticates to Expo using a repository secret named `EXPO_TOKEN` (an Expo access token). Configure it at:

GitHub Repository → Settings → Secrets and variables → Actions → New repository secret

* Name: `EXPO_TOKEN`
* Value: an Expo access token generated from the authenticated Expo account

Do not commit the token or paste it into chat.

## Troubleshooting

Expo Go says the SDK is incompatible: update Expo Go. QR won't connect: `npx expo start --tunnel`.
