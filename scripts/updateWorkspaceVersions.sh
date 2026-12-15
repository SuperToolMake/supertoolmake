#!/bin/bash
version=$1
echo "Setting version $version"
npm version --workspaces --no-git-tag-version "$version"
echo "Updating dependencies"
node scripts/syncLocalDependencies.js $version
echo "Syncing yarn workspace"
yarn
