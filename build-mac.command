#!/bin/bash
# Builds Blackbox for Mac as one DMG that runs on both Apple Silicon and Intel Macs.
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed. Install the LTS version from https://nodejs.org and run this again."
  read -n 1 -s -r -p "Press any key to close."; exit 1
fi
echo "Installing packages..."
npm install || { echo "npm install failed"; read -n 1; exit 1; }
echo "Preparing viewer libraries..."
npm run vendor || { echo "Preparing libraries failed"; read -n 1; exit 1; }
echo "Building the Mac app and DMG (this takes a few minutes)..."
npx electron-builder --mac dmg --universal --publish never || { echo "Build failed. Scroll up to see the error."; read -n 1; exit 1; }
echo ""
echo "Done. The DMG is in the release folder."
open release
