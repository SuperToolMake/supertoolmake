FROM node:26.15.1-bookworm-slim

LABEL com.centurylinklabs.watchtower.lifecycle.pre-check="scripts/watchtower-hooks/pre-check.sh"
LABEL com.centurylinklabs.watchtower.lifecycle.pre-update="scripts/watchtower-hooks/pre-update.sh"
LABEL com.centurylinklabs.watchtower.lifecycle.post-update="scripts/watchtower-hooks/post-update.sh"
LABEL com.centurylinklabs.watchtower.lifecycle.post-check="scripts/watchtower-hooks/post-check.sh"

WORKDIR /app

ENV PORT=4001
ENV COUCH_DB_URL=https://couchdb.budi.live:5984
ENV BUDIBASE_ENVIRONMENT=PRODUCTION
ENV SERVICE=app-service
ENV TOP_LEVEL_PATH=/

RUN apt-get update && apt-get install -y --no-install-recommends g++ make python3 jq \
    && rm -rf /var/lib/apt/lists/*
RUN npm install --global corepack@0.37.0 pm2 && corepack enable

WORKDIR /

COPY scripts/removeWorkspaceDependencies.sh scripts/removeWorkspaceDependencies.sh
RUN chmod +x ./scripts/removeWorkspaceDependencies.sh

WORKDIR /app
COPY packages/server/package.json .
COPY yarn.lock .yarnrc.yml ./
COPY package.json /tmp/root-package.json

COPY scripts/removeWorkspaceDependencies.sh scripts/removeWorkspaceDependencies.sh
RUN chmod +x ./scripts/removeWorkspaceDependencies.sh
RUN jq --slurpfile root /tmp/root-package.json \
    '.packageManager = $root[0].packageManager | .resolutions = $root[0].resolutions' \
    package.json > temp.json && mv temp.json package.json \
    && ./scripts/removeWorkspaceDependencies.sh package.json

# Install yarn packages with caching
ARG TARGETPLATFORM
RUN --mount=type=cache,id=supertoolmake-yarn4-${TARGETPLATFORM},target=/var/cache/yarn,sharing=locked \
    CXXFLAGS="-std=c++20" YARN_GLOBAL_FOLDER=/var/cache/yarn yarn workspaces focus --all --production \
    && rm -rf /tmp/* /root/.node-gyp /usr/local/lib/node_modules/npm/node_modules/node-gyp

COPY packages/server/dist/ dist/
COPY packages/server/docker_run.sh .
COPY packages/server/builder/ builder/
COPY packages/server/client/ client/
COPY packages/server/pm2.config.json .

ARG SUPER_VERSION
ARG GIT_COMMIT_SHA
# Ensuring the version argument is sent
RUN test -n "$SUPER_VERSION"
ENV SUPER_VERSION=$SUPER_VERSION
ENV DD_GIT_REPOSITORY_URL=https://github.com/budibase/budibase
ENV DD_GIT_COMMIT_SHA=$GIT_COMMIT_SHA
ENV DD_VERSION=$SUPER_VERSION

EXPOSE 4001

# have to add node environment production after install
# due to this causing yarn to stop installing dev dependencies
# which are actually needed to get this environment up and running
ENV NODE_ENV=production
# This is required for isolated-vm to work on Node 20+
ENV NODE_OPTIONS="--no-node-snapshot"
ENV CLUSTER_MODE=${CLUSTER_MODE}
ENV TOP_LEVEL_PATH=/app

CMD ["./docker_run.sh"]
