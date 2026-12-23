using System;

namespace Jellyfin.Plugin.JellyChat.Infrastructure;

internal sealed class JellyChatSyncPlayParticipant
{
    public JellyChatSyncPlayParticipant(string sessionId, Guid userId, string userName, object membershipIdentity)
    {
        SessionId = sessionId;
        UserId = userId;
        UserName = userName;
        MembershipIdentity = membershipIdentity;
    }

    public string SessionId { get; }

    public Guid UserId { get; }

    public string UserName { get; }

    public object MembershipIdentity { get; }

    /// <summary>
    /// Gets a value indicating whether the group is paused until this person has loaded the movie.
    /// </summary>
    public bool Waiting { get; init; }
}
