namespace Jellyfin.Plugin.JellyChat.Api;

/// <summary>
/// Request payload for adding or removing the caller's emoji on a message.
/// </summary>
public class JellyChatReactionRequest
{
    /// <summary>
    /// Gets or sets the emoji.
    /// </summary>
    public string? Emoji { get; set; }

    /// <summary>
    /// Gets or sets a value indicating whether the caller's emoji should be on the message.
    /// </summary>
    public bool Active { get; set; }

    /// <summary>
    /// Gets or sets the sender session identifier from the web client.
    /// </summary>
    public string? SenderSessionId { get; set; }
}
