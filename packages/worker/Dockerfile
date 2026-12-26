FROM node:26.15.1-bookworm-slim

LABEL com.centurylinklabs.watchtower.lifecycle.pre-check="scripts/watchtower-hooks/pre-check.sh"
LABEL com.centurylinklabs.watchtower.lifecycle.pre-update="scripts/watchtower-hooks/pre-update.sh"
LABEL com.centurylinklabs.watchtower.lifecycle.post-update="scripts/watchtower-hooks/post-update.sh"
LABEL com.centurylinklabs.watchtower.lifecycle.post-check="scripts/watchtower-hooks/post-check.sh"


RUN apt-get update && apt-get install -y --no-install-recommends g++ make python3 jq \
    && rm -rf /var/lib/apt/lists/*
RUN npm install --global corepack@0.37.0 pm2 && corepack enable

WORKDIR /

COPY scripts/removeWorkspaceDependencies.sh scripts/removeWorkspaceDependencies.sh
RUN chmod +x ./scripts/removeWorkspaceDependencies.sh




WORKDIR /app
COPY packages/worker/package.json .
COPY yarn.lock .yarnrc.yml ./
COPY package.json /tmp/root-package.json

RUN jq --slurpfile root /tmp/root-package.json \
    '.packageManager = $root[0].packageManager | .resolutions = $root[0].resolutions' \
    package.json > temp.json && mv temp.json package.json \
    && ../scripts/removeWorkspaceDependencies.sh package.json

ARG TARGETPLATFORM
RUN --mount=type=cache,id=supertoolmake-yarn4-${TARGETPLATFORM},target=/var/cache/yarn,sharing=locked \
    YARN_GLOBAL_FOLDER=/var/cache/yarn yarn workspaces focus --all --production

COPY packages/worker/dist/ dist/
COPY packages/worker/docker_run.sh .
COPY packages/worker/pm2.config.json .

EXPOSE 4001

# have to add node environment production after install
# due to this causing yarn to stop installing dev dependencies
# which are actually needed to get this environment up and running
ENV NODE_ENV=production
# this is required for isolated-vm to work on Node 20+
ENV NODE_OPTIONS="--no-node-snapshot"
ENV CLUSTER_MODE=${CLUSTER_MODE}
ENV SERVICE=worker-service

ARG SUPER_VERSION
ARG GIT_COMMIT_SHA
# Ensuring the version argument is sent
RUN test -n "$SUPER_VERSION"
ENV SUPER_VERSION=$SUPER_VERSION
ENV DD_GIT_REPOSITORY_URL=https://github.com/budibase/budibase
ENV DD_GIT_COMMIT_SHA=$GIT_COMMIT_SHA
ENV DD_VERSION=$SUPER_VERSION

CMD ["./docker_run.sh"]
