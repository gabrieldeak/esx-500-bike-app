#!/usr/bin/env bash
# One-time setup of the iPad app. Run from the project folder on your Mac: npm run ios:setup
set -euo pipefail
cd "$(dirname "$0")/.."

# xcodebuild -version fails when only the Command Line Tools are installed (their xcodebuild is a stub)
xcodebuild -version >/dev/null 2>&1 || { echo "Xcode is needed: install it from the Mac App Store, open it once, then run: sudo xcode-select -s /Applications/Xcode.app — then rerun."; exit 1; }

echo "1/5 Installing packages…"
npm install

echo "2/5 Building the web code…"
npm run build

if [ ! -d ios ]; then
  echo "3/5 Creating the Xcode project…"
  npx cap add ios
else
  echo "3/5 Xcode project already exists, skipping"
fi

PLIST=ios/App/App/Info.plist
echo "4/5 Adding the Bluetooth permission text…"
/usr/libexec/PlistBuddy -c "Delete :NSBluetoothAlwaysUsageDescription" "$PLIST" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :NSBluetoothAlwaysUsageDescription string 'ESX 500 uses Bluetooth to connect to your exercise bike and set its resistance.'" "$PLIST"

echo "    Hiding the status bar (full screen)…"
for KEY in UIStatusBarHidden UIViewControllerBasedStatusBarAppearance; do
  /usr/libexec/PlistBuddy -c "Delete :$KEY" "$PLIST" 2>/dev/null || true
done
/usr/libexec/PlistBuddy -c "Add :UIStatusBarHidden bool true" "$PLIST"
/usr/libexec/PlistBuddy -c "Add :UIViewControllerBasedStatusBarAppearance bool false" "$PLIST"

echo "    Showing saved rides in the Files app (On My iPad › ESX 500)…"
for KEY in UIFileSharingEnabled LSSupportsOpeningDocumentsInPlace; do
  /usr/libexec/PlistBuddy -c "Delete :$KEY" "$PLIST" 2>/dev/null || true
  /usr/libexec/PlistBuddy -c "Add :$KEY bool true" "$PLIST"
done

echo "    Setting the app icon (optional step)…"
npx --yes @capacitor/assets@4 generate --ios || echo "    (icon step skipped — the app still works)"

echo "5/5 Syncing and opening Xcode…"
npx cap sync ios
npx cap open ios

cat <<'MSG'

In Xcode:
  1. Click "App" at the top of the left sidebar, then the "Signing & Capabilities" tab.
  2. Team: choose your name (Personal Team). Add your Apple ID under Xcode > Settings > Accounts if it isn't listed.
  3. If it says the bundle identifier is taken, change "uk.home.esx500programs" to something unique, e.g. add your initials.
  4. Plug in the iPad, pick it at the top of the window, and press the ▶ Run button.
  5. First time only, on the iPad: Settings > Privacy & Security > Developer Mode on (it restarts),
     then Settings > General > VPN & Device Management > trust your Apple ID.

Every 7 days: plug the iPad in, run `npm run ios:update`, pick the iPad from the list (no Xcode window needed).
MSG
