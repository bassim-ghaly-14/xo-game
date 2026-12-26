# XO Mind-Game

Offline two-players tic-tac-toe with three pieces each. Player-One starts. Place three pieces, then move one of his pieces to any empty cell per turn. Three in a H/V line or cross line wins. A position repeated three times (same player to move) is a draw.

Stack: Expo, React Native, strict TypeScript. Logic: `src/engine.ts`; UI: `App.tsx`; tests: `tests/`.

## Run (Node LTS required)

    npm install
    npx expo start        # scan the QR code with your iPhone (Expo Go)
    npm test
    npm run typecheck

## Android APK

    npx eas-cli@latest login
    npx eas-cli@latest build -p android --profile preview

Needs a free Expo account; download the APK from the link EAS prints.

## iOS native build (needs Xcode)

    npx expo run:ios

## Troubleshooting

Expo Go says the SDK is incompatible: update Expo Go. QR won't connect: `npx expo start --tunnel`.
