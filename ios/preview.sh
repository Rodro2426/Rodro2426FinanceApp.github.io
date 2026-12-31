#!/bin/zsh
# Opens the iPhone app in a phone-sized window on this Mac, without Xcode. Run `npm run native` in app/ first.
# Uses its own data, apart from the browser's: ios/preview.sh [folder] [language]
set -e
cd "${0:A:h}"
out=${1:-$(mktemp -d)}; app=$out/Pockets.app/Contents
rm -rf $app; mkdir -p $app/MacOS $app/Resources
cp -R web $app/Resources/web
printf '<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>preview.pockets</string><key>CFBundleExecutable</key><string>Pockets</string><key>CFBundleName</key><string>POCKETS</string><key>NSHighResolutionCapable</key><true/></dict></plist>' > $app/Info.plist
swiftc -swift-version 6 -default-isolation MainActor -target arm64-apple-macos26.0 -parse-as-library -o $app/MacOS/Pockets Pockets/*.swift Shared/*.swift
exec $app/MacOS/Pockets -AppleLanguages "(${2:-es})" -ApplePersistenceIgnoreState YES
