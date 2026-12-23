<p align="center"><img src="assets/brand/jellychat-256.png" width="128" height="128" alt="JellyChat logo"></p>

# JellyChat

**Watch together. Chat in sync.**

Chat for Jellyfin SyncPlay watch parties. It lives inside Jellyfin Web, uses the SyncPlay group as the room, and needs no extra server or port.

| Beside the movie | On the movie |
| --- | --- |
| ![Chat in a panel next to the player, in the Jellyfin look](assets/screenshot-beside.png) | ![Chat messages placed over the picture like subtitles](assets/screenshot-on-movie.png) |

Film: "Sintel", (c) 2010 Blender Foundation, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).

## Features

- Room chat with replies, copy, jump-to-original and typing indicators.
- Two looks: Jellyfin, which follows the colors of your Jellyfin theme, and Violet, with rounded bubbles. Admins can also make a Custom theme with their own colors, corners and blur.
- Chat sits beside the movie, or on the movie like subtitles. New messages show for a few seconds while chat is closed.
- Emoji reactions on messages, with a count and the names of who reacted.
- Mention someone with `@`, open links in a new tab, and click a movie time such as `1:23:45` to move the whole room there.
- Edit your last message with the up arrow, and delete your own messages. The room owner can delete anyone's.
- Search and send GIFs from GIPHY. Off until the server owner adds a free GIPHY key.
- See who is here with their Jellyfin pictures, and who the room is waiting for while someone loads.
- The browser tab shows how many messages you missed, and a line in chat shows where they start. A sound for new messages is off until you turn it on.
- Quick emoji that float over the video, a searchable emoji picker, favorites and recent emoji.
- Playback rows for play, pause, seek, start and the next item in the queue, with the name of the person who did it, on any app.
- Optional per-room password owned by the SyncPlay group owner.
- Per-user settings saved on your Jellyfin account, so your look follows you between devices.
- `C` keyboard shortcut to open and close chat.
- A header button on normal pages and a JellyChat button inside the player.
- On an upright phone the movie moves to the top and chat sits below it. Tap a message to react, reply, copy, edit or delete.

## Installation

Install JellyChat through the Jellyfin plugin catalog by adding this plugin repository:

```text
Dashboard -> Plugins -> Repositories -> Add
```

```text
Repository Name: JellyChat
Repository URL: https://raw.githubusercontent.com/itsmeares/jellychat/main/manifest.json
```

Save the repository, install `JellyChat` from the catalog, then restart Jellyfin.

JellyChat `v2.0.0` and later, including 3.0, target Jellyfin `12.x` with target ABI `12.0.0.0`.
Jellyfin `10.11.x` installations remain supported by JellyChat `v1.2.0` with
target ABI `10.11.0.0`; the plugin catalog selects the compatible release.

## Manual Install

Use the repository install when possible. For manual installs, download the release zip compatible with your Jellyfin version from the [GitHub releases page](https://github.com/itsmeares/jellychat/releases), extract it into a Jellyfin plugin folder named `JellyChat`, then restart Jellyfin.

Common plugin folder locations include:

```text
Windows: C:\ProgramData\Jellyfin\Server\plugins\JellyChat
Linux:   /var/lib/jellyfin/plugins/JellyChat
macOS:   ~/.local/share/jellyfin/plugins/JellyChat
```

Use the plugin directory for your Jellyfin server data path if it differs.

## Usage

1. Join or create a SyncPlay group.
2. Open JellyChat from the header button, the player button or by pressing `C`.
3. Send messages, reply, react with emoji and keep watching.

The gear icon in the chat opens your settings: look (Jellyfin, Violet or the server default), beside or on the movie, hide-while-watching, the shortcut, width, panel side and your quick emoji. Settings are saved per Jellyfin user on the server. Width and panel side stay on each device.

The user who creates the SyncPlay group owns its room and can set, change or remove a room password in the same settings panel. The password only protects JellyChat, not SyncPlay. Access is per Jellyfin session, so another device on the same account unlocks separately. When the owner leaves, ownership passes to the earliest remaining participant.

## Admin settings

Open **Dashboard, Plugins, JellyChat**.

- **Theme.** Pick the default theme for everyone (Jellyfin, Violet or Custom). Custom lets you change the accent, background, surface and text colors, message style, which side your own messages sit on, corners, frosted glass and blur strength, with a live preview.
- **Behavior.** Where chat opens (beside or on the movie), hide-while-watching, the `C` shortcut, and **Let users change their look**. When that switch is off, everyone gets the admin's choices. Users can still change width, panel side, sound and quick emoji. **GIPHY API key** turns on GIF search.
- **Advanced.** Custom CSS that loads after the theme. The `--jc-*` variables are the supported hooks, and the old `--jellychat-*` variables from 2.x still work in the Custom theme.

Class names changed in 3.0. Custom CSS written against 2.x class names needs updating.

## Privacy and storage

Chat lives in server memory only. JellyChat keeps the last 200 events per room, writes no chat logs to disk, and discards a room when its last participant leaves. A server restart clears all rooms.

JellyChat contacts no other service unless the server owner adds a GIPHY key. With a key, browsers search and load GIFs straight from GIPHY, which GIPHY requires. GIPHY then sees the search words and the IP address of everyone who opens the GIF search or sees a GIF. Everyone who can sign in can also find the key. A free key allows 100 searches an hour for the whole server.

## Client compatibility

| Client | Support |
| --- | --- |
| Jellyfin Web (desktop browsers) | Supported. |
| Jellyfin Desktop and Jellium | Supported. They load the server's web client, so the same UI runs. |
| Tablet browsers | Supported, with larger touch targets. |
| Phone browsers, landscape | Supported. |
| Phone browsers, portrait | Supported. Chat sits below the movie. |
| Official Jellyfin iOS app | Chat works outside playback only. The app plays video natively, so no web page, and no chat, can sit on top of it. This is a platform limit. |

Other native Jellyfin clients that do not use Jellyfin Web are not JellyChat targets.

## How it stays light

A client sends about one request every 25 seconds while idle. The server holds a long poll open and answers as soon as a message, a reaction, a playback event or a room change arrives. Messages go out as normal POST requests. A hidden tab keeps asking while you are in a room, so it can count new messages, and pauses otherwise.

## Documentation

- [Development](docs/development.md): repo layout, frontend build, .NET publish, local deploy and tests.
- [Release](docs/release.md): version bump, build, zip packaging, GitHub release asset and manifest update flow.
- [Troubleshooting](docs/troubleshooting.md): missing button, cross-device messages, SyncPlay resolution, reverse proxy checks and `JellyChat.debug()`.
- [Contributing](.github/CONTRIBUTING.md): what fits, PR titles and the checks to run.
- [Security](.github/SECURITY.md): report security problems privately.

## Acknowledgements

JellyChat started as a fork of [AbhayVAshokan/jellyfin-syncplay-chat](https://github.com/AbhayVAshokan/jellyfin-syncplay-chat), the original Syncplay Chat plugin for Jellyfin.

This project has since been renamed, refactored, and extended with a JellyChat-owned room event backend, a React/Vite injected frontend, self-contained Jellyfin Web injection, and Jellyfin Web layout work for desktop, tablet, and phone viewing.

Thanks to the original Syncplay Chat project for providing the starting point.

## AI-assisted development

Most of JellyChat's application code and tests were written with AI coding tools. I direct the architecture, priorities, and product decisions. User-facing documentation is reviewed and finalized by me.

## License

This repository includes a GPL-3.0 license file. If GPL-3.0 terms apply to your distribution, distribute JellyChat under GPL-3.0 and preserve the required notices.
