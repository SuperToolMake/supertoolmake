#!/bin/bash
KEEP="dist|package.json|yarn.lock|client|builder|build|pm2.config.json|docker_run.sh"
echo "Removing unneeded build files:"
ls | egrep -v $KEEP | xargs rm -rfv
yarn workspaces focus --all --production
