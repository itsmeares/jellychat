<div align="center">

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/brand/wordmark-dark.svg"><img src="assets/brand/wordmark-light.svg" width="360" alt="JellyChat"></picture>

<h3>Watch together. Chat in sync.</h3>

<p>
<a href="#install"><img height="32" src="https://img.shields.io/badge/Install-6d5ae6?style=for-the-badge" alt="Install"></a>&nbsp;
<a href="#guides"><img height="32" src="https://img.shields.io/badge/Guides-2b2740?style=for-the-badge" alt="Guides"></a>&nbsp;
<a href="https://github.com/itsmeares/jellychat/discussions"><img height="32" src="https://img.shields.io/badge/Ask_a_question-2b2740?style=for-the-badge" alt="Ask a question"></a>
</p>

<img src="assets/screenshots/on-the-movie.webp" width="100%" alt="Three friends chat on top of a movie in Jellyfin, with reactions, a reply and a mention">

<p>Chat for Jellyfin SyncPlay watch parties, right inside Jellyfin Web.<br>Free and open source. No extra server, port or account.</p>

<p>
<a href="https://github.com/itsmeares/jellychat/releases/latest"><img src="https://img.shields.io/github/v/release/itsmeares/jellychat?style=flat-square&label=release&labelColor=1d1836&color=6d5ae6" alt="Latest release"></a>
<a href="LICENSE"><img src="https://img.shields.io/github/license/itsmeares/jellychat?style=flat-square&labelColor=1d1836&color=6d5ae6" alt="License: GPL-3.0"></a>
<a href="https://github.com/itsmeares/jellychat/actions/workflows/build.yaml"><img src="https://img.shields.io/github/actions/workflow/status/itsmeares/jellychat/build.yaml?branch=main&style=flat-square&label=tests&labelColor=1d1836" alt="Tests"></a>
</p>

</div>

<table>
<tr>
<td width="50%" valign="top">
<img src="assets/screenshots/react.webp" width="100%" alt="Chat with a heart reaction, a reply and a highlighted mention">
<b>React, reply and mention</b><br>
Answer one message, tag a friend with <code>@</code>, or leave a heart. You can edit and delete what you sent.
</td>
<td width="50%" valign="top">
<img src="assets/screenshots/gifs.webp" width="100%" alt="GIF search open above the message box">
<b>Send GIFs</b><br>
Search GIPHY without leaving the movie. It stays off until the server owner adds a free key.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="assets/screenshots/waiting.webp" width="100%" alt="The top of the chat says Waiting for tomas">
<b>Know who you're waiting for</b><br>
The movie stopped? Chat shows whose player is still loading, and who is in the room.
</td>
<td width="50%" valign="top">
<img src="assets/screenshots/jump.webp" width="100%" alt="A movie time in a message, and rows that show who jumped, resumed and paused">
<b>Jump to a moment</b><br>
Type a time like <code>4:12</code>. Anyone can click it to take the whole room there.
</td>
</tr>
</table>

## Beside the movie, or on your phone

<img src="assets/screenshots/beside-and-phone.webp" width="100%" alt="Chat in a panel beside the movie on a computer, and below the movie on a phone">

Put chat beside the movie or on top of it like subtitles. On a phone held upright, the movie moves up and chat sits below. JellyChat follows the colors of your Jellyfin theme, and your settings follow your Jellyfin account.

## Install

You need Jellyfin 12 and an admin account.

1. In Jellyfin, open **Dashboard > Plugins** and choose **Manage Repositories**.
2. Choose **New Repository**, name it `JellyChat` and paste this address:

   ```text
   https://raw.githubusercontent.com/itsmeares/jellychat/main/manifest.json
   ```

3. Go back to **Plugins**, open **JellyChat** and choose **Install**.
4. Restart Jellyfin.

To chat, join a SyncPlay group and press `C`, or use the chat button at the top of the page. Everyone in the group is in the same room.

Installing by hand, updating, or still on Jellyfin 10.11? See [Install and update](docs/install.md).

## Where it works

| Where you watch | Chat |
| --- | --- |
| Web browser on a computer, tablet or phone | Yes |
| Jellyfin Desktop and Jellium | Yes, they show the same web page |
| Jellyfin app for iPhone and iPad | Only outside the player, because the app plays video on its own screen |
| Apps that don't use Jellyfin Web, such as most TV apps | No |

## Private by design

Chat stays in your server's memory and is never written to disk. A room keeps its last 200 events and disappears when the last person leaves.

JellyChat talks to no other service unless the server owner turns on GIFs. Then browsers load them straight from GIPHY. [What GIPHY can see](docs/server-settings.md#gifs)

## Guides

- [Using JellyChat](docs/using-jellychat.md): messages, reactions, your settings and room passwords
- [Server settings](docs/server-settings.md): themes, defaults, GIFs and custom CSS
- [Install and update](docs/install.md): updates, manual install and older Jellyfin versions
- [Troubleshooting](docs/troubleshooting.md): missing button, messages that don't arrive, reverse proxies
- [Development](docs/development.md) and [Release](docs/release.md): for people working on JellyChat

## Community

[Ask a question](https://github.com/itsmeares/jellychat/discussions), [report a bug or suggest a feature](https://github.com/itsmeares/jellychat/issues/new/choose), or read how to [contribute](.github/CONTRIBUTING.md). Please report security problems [privately](.github/SECURITY.md). Everyone follows the [code of conduct](.github/CODE_OF_CONDUCT.md).

## Acknowledgements

JellyChat started as a fork of [AbhayVAshokan/jellyfin-syncplay-chat](https://github.com/AbhayVAshokan/jellyfin-syncplay-chat), the original Syncplay Chat plugin for Jellyfin. It has been rewritten since. Thanks to that project for the starting point.

The pictures show JellyChat over the open film "Sintel", (c) 2010 Blender Foundation, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).

## AI-assisted development

Most of JellyChat's application code and tests were written with AI coding tools. I direct the architecture, priorities, and product decisions. User-facing documentation is reviewed and finalized by me.

## License

JellyChat is licensed under the [GPL-3.0](LICENSE).
