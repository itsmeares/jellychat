using System;

namespace Jellyfin.Plugin.JellyChat.Api;

/// <summary>
/// A person in the room.
/// </summary>
public sealed class JellyChatPerson
{
    /// <summary>
    /// Gets the Jellyfin user identifier.
    /// </summary>
    public required Guid UserId { get; init; }

    /// <summary>
    /// Gets the Jellyfin user name.
    /// </summary>
    public required string UserName { get; init; }

    /// <summary>
    /// Gets a value indicating whether this person owns the room.
    /// </summary>
    public bool IsOwner { get; init; }

    /// <summary>
    /// Gets a value indicating whether the group is paused until this person has loaded the movie.
    /// </summary>
    public bool Waiting { get; init; }

    /// <summary>
    /// Gets or sets the tag of the Jellyfin profile picture, or null without a picture.
    /// </summary>
    public string? PictureTag { get; set; }
}
