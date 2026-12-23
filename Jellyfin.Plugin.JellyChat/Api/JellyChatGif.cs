namespace Jellyfin.Plugin.JellyChat.Api;

/// <summary>
/// A GIF from GIPHY in a chat message. Its title is the text of the message.
/// </summary>
public sealed class JellyChatGif
{
    /// <summary>
    /// Gets or sets the picture address on giphy.com.
    /// </summary>
    public string Url { get; set; } = string.Empty;

    /// <summary>
    /// Gets or sets the width in pixels.
    /// </summary>
    public int Width { get; set; }

    /// <summary>
    /// Gets or sets the height in pixels.
    /// </summary>
    public int Height { get; set; }
}
