# Development

JellyChat is a .NET 10 Jellyfin server plugin with an injected React frontend for Jellyfin Web.

## Repo Layout

- `Jellyfin.Plugin.JellyChat/`: .NET plugin project, API controllers, plugin configuration, embedded web assets, and Jellyfin Web injection middleware.
- `Jellyfin.Plugin.JellyChat/Api/`: the HTTP routes listed under [Assets and API](#assets-and-api).
- `Jellyfin.Plugin.JellyChat/Infrastructure/`: in-memory room state, authoritative SyncPlay resolution, asset provider, and web injection startup/middleware.
- `Jellyfin.Plugin.JellyChat.Tests/`: .NET tests.
- `Jellyfin.Plugin.JellyChat/Web/`: generated `jellychat.css` and `jellychat.js` served by the plugin.
- `web-src/`: React/Vite/TypeScript source for the injected Jellyfin Web client.
- `scripts/deploy-dev.sh`: debug publish and copy into a Jellyfin plugin folder.
- `scripts/release-notes.mjs`: release notes built from merged PR titles.
- `scripts/screenshots.mjs`: hand-run screenshots against a throwaway Jellyfin.
- `docs/`: user guides, and documentation for development, release, and troubleshooting.

## Frontend Build

Install frontend dependencies once:

```bash
cd web-src
npm ci
```

Build the injected frontend:

```bash
npm run build
```

The build writes stable asset names into the plugin project:

```text
Jellyfin.Plugin.JellyChat/Web/jellychat.css
Jellyfin.Plugin.JellyChat/Web/jellychat.js
```

`dotnet publish` runs `npm run build` when `web-src/node_modules` exists. It does not install frontend dependencies, so run `npm ci` separately.

## .NET Publish

From the repository root:

```bash
dotnet publish Jellyfin.Plugin.JellyChat/Jellyfin.Plugin.JellyChat.csproj -c Release
```

Publish output is written to:

```text
Jellyfin.Plugin.JellyChat/bin/Release/net10.0/publish/
```

For debug builds:

```bash
dotnet publish Jellyfin.Plugin.JellyChat.sln -c Debug
```

## Local Dev Deploy

From the repository root, point the script at the JellyChat folder inside a throwaway Jellyfin's plugin directory:

```bash
PLUGIN_DIR="/path/to/jellyfin/config/plugins/JellyChat" ./scripts/deploy-dev.sh
```

or at the Jellyfin data folder:

```bash
JELLYFIN_DATA_DIR="/path/to/jellyfin/config" ./scripts/deploy-dev.sh
```

The script publishes Debug output to `out/debug/` and copies it into the plugin folder. It uses `dotnet` when installed, and otherwise builds the web assets with npm and publishes in the `mcr.microsoft.com/dotnet/sdk:10.0` container with `-p:SkipWebBuild=true`.

Restart Jellyfin after each deploy.

## Useful Debug Commands

Build checks:

```bash
cd web-src
npm run check
npm test
npm run build
cd ..
dotnet publish Jellyfin.Plugin.JellyChat/Jellyfin.Plugin.JellyChat.csproj -c Release
git diff --check
```

Browser console checks:

```js
JellyChat.debug()
```

Useful asset and API checks from an authenticated Jellyfin browser session:

```text
/JellyChat/Assets/jellychat.css
/JellyChat/Assets/jellychat.js
/JellyChat/Config
/JellyChat/Sync
/JellyChat/Room
/JellyChat/Events
```

If Jellyfin runs under a base path, include that base path, for example `/jellyfin/JellyChat/Assets/jellychat.js`.

## Assets and API

The plugin injects same-origin external asset tags into Jellyfin Web and serves the built files from:

```text
GET /JellyChat/Assets/jellychat.css
GET /JellyChat/Assets/jellychat.js
```

The client keeps one long poll open for new events, the room and its members:

```text
GET /JellyChat/Sync
```

Messages use:

```text
GET    /JellyChat/Events
POST   /JellyChat/Events
PUT    /JellyChat/Events/{eventId}
DELETE /JellyChat/Events/{eventId}
PUT    /JellyChat/Events/{eventId}/Reaction
```

Room metadata and password actions use:

```text
GET    /JellyChat/Room
POST   /JellyChat/Room/Unlock
PUT    /JellyChat/Room/Password
DELETE /JellyChat/Room/Password
```

Room ownership, password hashes, session access grants, join order, history, typing state, and other temporary room data stay in memory. They are reconciled against authenticated Jellyfin sessions and authoritative SyncPlay membership. The final participant leaving destroys the complete JellyChat room state. API responses expose only the protection, current-session access, and current-user ownership flags needed by the frontend; they never return the password or its hash.

Jellyfin SyncPlay still owns playback synchronization. JellyChat only uses SyncPlay room/session data to decide which chat room the current client belongs to.
