#!/bin/zsh
# Opens the iPhone screens in a phone-sized window on this Mac, without Xcode, to look at them quickly. The iPhone tab
# bar and its behaviour only show in the simulator. Uses its own throwaway data folder: ios/preview.sh [folder] [language]
set -e
cd "${0:A:h}"
out=${1:-$(mktemp -d)}; app=$out/Pockets.app/Contents
mkdir -p $app/MacOS $app/Resources $out/home
cp Pockets/brain.jsbundle $app/Resources/
printf '<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>preview.pockets</string><key>CFBundleExecutable</key><string>Pockets</string><key>CFBundleName</key><string>POCKETS</string><key>NSHighResolutionCapable</key><true/></dict></plist>' > $app/Info.plist
swiftc -swift-version 6 -default-isolation MainActor -target arm64-apple-macos26.0 -parse-as-library -o $app/MacOS/Pockets Pockets/*.swift
CFFIXED_USER_HOME=$out/home exec $app/MacOS/Pockets -AppleLanguages "(${2:-es})" -ApplePersistenceIgnoreState YES
