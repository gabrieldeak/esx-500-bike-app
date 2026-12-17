#!/bin/zsh
# Double-click in Finder to rebuild the iPad app and install it on the plugged-in iPad (the weekly re-sign).
# Works from a link on the Desktop too: ${0:A} follows the link back to this file.
cd "${0:A:h}/.." || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"   # Finder doesn't load the shell profile
finish() { echo; echo "$1"; read -k1 "?Press any key to close."; exit; }

echo "ESX 500: updating the iPad app…"
ID=$(xcrun devicectl list devices 2>/dev/null | grep -i ipad | grep -iwE 'connected|available' | grep -oE '[0-9A-F]{8}-[0-9A-F]{16}' | head -1)
[ -z "$ID" ] && finish "No iPad found. Plug it in with the cable, unlock it, tap Trust if asked, then double-click this again."

# Not `npx cap run ios`: its native-run fails on Xcode 27 ("Unable to retrieve simulator list").
DD="$HOME/Library/Developer/Xcode/DerivedData/esx500-ipad"
if npm run build && npx cap sync ios &&
   xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug -destination "id=$ID" \
     -derivedDataPath "$DD" -allowProvisioningUpdates -quiet build &&
   xcrun devicectl device install app --device "$ID" "$DD/Build/Products/Debug-iphoneos/App.app"; then
  finish "Done: the app is on the iPad and works for another 7 days."
else
  finish "Something went wrong (see above). If it mentions signing or a profile, run: npx cap open ios, then press ▶ in Xcode once."
fi
