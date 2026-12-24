# Using JellyChat

Join or create a SyncPlay group in Jellyfin Web. The group is the chat room, so everyone who joins it can talk.

Open chat with the button at the top of the page, the button in the player, or the `C` key. The top button shows only while you are in a group.

## Messages

- **Reply** to a message to keep its text above your answer. Click the quoted text to go to the original.
- **React** with an emoji. The count shows how many people reacted, and pointing at it shows their names.
- **Mention** someone with `@` and their name.
- **Edit** your last message by pressing the up arrow in an empty message box.
- **Delete** your own messages. The room owner can delete anyone's.
- **Copy** a message, or open a link from it in a new tab.
- **Send a GIF** with the GIF button. It shows only when the server owner has [turned GIFs on](server-settings.md#gifs).

On a phone, tap a message to see these actions.

`Enter` sends, `Shift+Enter` starts a new line, and `Escape` closes chat.

The emoji picker has search, favorites and the emoji you used last. The quick emoji next to the message box float over the video when you click them.

## Watching together

- The top of the chat shows who is in the room. When the movie stops because someone is still loading, it shows who.
- Type a movie time such as `4:12` or `1:23:45`. Anyone can click it to move the whole room there.
- Small rows in chat show who started, paused, resumed or jumped, and when the next item in the queue starts. They also appear when that person uses another Jellyfin app.

## New messages

While chat is closed, new messages show for a few seconds. When the browser tab is in the background, its title counts the messages you missed, and a line in chat marks where they start.

## Your settings

Choose the gear icon in the chat.

| Setting | What it does |
| --- | --- |
| Look | **Jellyfin** follows the colors of your Jellyfin theme. **Violet** has rounded, colored bubbles. **Server default** follows the server owner's choice. |
| Beside or on the movie | Puts chat in its own panel, or over the picture like subtitles. |
| Hide while watching | Closes chat on the movie after a few quiet seconds. |
| Play a sound | Plays a sound for new messages. Off until you turn it on. |
| Width and panel side | Kept on this device only. |
| Press C to open chat | Turns the shortcut on or off. |
| Quick emoji | Picks the emoji next to the message box. |

Everything except width and panel side is saved on your Jellyfin account, so it follows you to other devices. The server owner can choose the look for everyone. You can then still change width, side, sound and quick emoji.

## Room password

The person who creates the SyncPlay group owns the room. They can set, change or remove a password at the bottom of the chat settings.

- The password protects the chat only. People can still join the group and watch.
- Each device unlocks separately, even on the same account.
- When the owner leaves, the person who has been in the room the longest becomes the owner.
- When the last person leaves, the room, its messages and its password are gone.
