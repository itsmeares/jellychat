namespace Jellyfin.Plugin.JellyChat.Api;

/// <summary>
/// Request payload for changing the text of the caller's own message.
/// </summary>
public class JellyChatEditRequest
{
    /// <summary>
    /// Gets or sets the new text.
    /// </summary>
    public string? Text { get; set; }

    /// <summary>
    /// Gets or sets the sender session identifier from the web client.
    /// </summary>
    public string? SenderSessionId { get; set; }
}
