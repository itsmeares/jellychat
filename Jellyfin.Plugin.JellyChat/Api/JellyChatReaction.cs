using System.Collections.Generic;

namespace Jellyfin.Plugin.JellyChat.Api;

/// <summary>
/// One emoji on a chat message, with the people who picked it.
/// </summary>
public class JellyChatReaction
{
    /// <summary>
    /// Gets the emoji.
    /// </summary>
    public required string Emoji { get; init; }

    /// <summary>
    /// Gets the people who picked the emoji, first one first.
    /// </summary>
    public required IReadOnlyList<JellyChatReactionUser> Users { get; init; }
}
