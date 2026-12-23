using System;

namespace Jellyfin.Plugin.JellyChat.Api;

/// <summary>
/// A person who reacted to a chat message.
/// </summary>
/// <param name="UserId">The Jellyfin user identifier.</param>
/// <param name="UserName">The Jellyfin user name.</param>
public sealed record JellyChatReactionUser(Guid UserId, string UserName);
