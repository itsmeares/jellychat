# Install and update

The [short version](../README.md#install) adds the JellyChat repository to Jellyfin and installs the plugin from the catalog. This page covers the rest.

## Update

Jellyfin looks for plugin updates once a day and when it starts, and downloads them by itself. **Restart Jellyfin** to turn on the new version.

To update right away:

1. Open **Dashboard > Scheduled Tasks** and run **Update Plugins**.
2. Restart Jellyfin.
3. Reload Jellyfin in every open browser tab, because an old tab keeps the old chat.

Rooms live in memory, so a restart clears the chat.

## Which version you get

| Your Jellyfin | JellyChat |
| --- | --- |
| 12 | The latest version |
| 10.11.8 or a later 10.11 | 1.2.0, which gets no more updates |

The catalog picks the right one for you.

## Install by hand

Use the catalog when you can, because it also keeps JellyChat up to date.

1. Download the ZIP from the [latest release](https://github.com/itsmeares/jellychat/releases/latest).
2. Extract it into a folder named `JellyChat` inside your Jellyfin plugin folder:

   | System | Usual folder |
   | --- | --- |
   | Windows | `C:\ProgramData\Jellyfin\Server\plugins\JellyChat` |
   | Linux | `/var/lib/jellyfin/plugins/JellyChat` |
   | macOS | `~/.local/share/jellyfin/plugins/JellyChat` |
   | Docker | `/config/plugins/JellyChat` in the container |

3. Restart Jellyfin.

The button doesn't show? See [Troubleshooting](troubleshooting.md#chat-button-missing).
