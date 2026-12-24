# Server settings

As an admin, open **Dashboard > Plugins > JellyChat** and choose **Settings**.

## Theme

**Default theme** is what everyone sees until they pick another one.

| Theme | Look |
| --- | --- |
| Jellyfin | Follows the colors of the Jellyfin theme each person uses. |
| Violet | Rounded panel with colored bubbles. |
| Custom | Your own accent, background, surface and text colors, message style, message side, corners and frosted glass, with a live preview. |

## Behavior

- **Where chat opens:** beside the movie or on the movie.
- **Hide while watching:** chat on the movie closes after a few quiet seconds.
- **Keyboard shortcut:** `C` opens and closes chat. When you turn it off here, it is off for everyone.
- **Let users change their look:** when off, everyone gets your choices. People can still change width, side, sound and quick emoji.

## GIFs

GIF search is off until you add a free GIPHY key.

1. Open [developers.giphy.com](https://developers.giphy.com/) and sign in, or create an account.
2. Choose **Create an API Key**, then **API** (not SDK), then **Next Step**.
3. Enter an app name and a short description, and pick **Web** as the platform.
4. Accept the terms and choose **Create API Key**.
5. Paste the key into **GIPHY API key** in the JellyChat settings and save.

What to know before you turn it on:

- Browsers search and load GIFs straight from GIPHY, because GIPHY requires it. GIPHY sees the search words, and the IP address of everyone who opens the GIF search or sees a GIF.
- Everyone who can sign in to your Jellyfin can find the key.
- A free key allows 100 searches an hour for the whole server.

To turn GIFs off, empty the field and save.

## Custom CSS

**Advanced > Custom CSS** loads after the theme. Reload Jellyfin Web to see changes.

Change the `--jc-*` variables listed on that page where you can. They keep working between versions.

Coming from JellyChat 2? The old `--jellychat-*` variables still work in the Custom theme, but class names changed in 3.0, so CSS written for the old names needs updating.
