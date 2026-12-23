using System;

namespace Jellyfin.Plugin.JellyChat.Infrastructure;

internal sealed class JellyChatRoomAccessState
{
    public JellyChatRoomAccessState(bool passwordProtected, bool authorized, bool isOwner, Guid ownerUserId)
    {
        PasswordProtected = passwordProtected;
        Authorized = authorized;
        IsOwner = isOwner;
        OwnerUserId = ownerUserId;
    }

    public bool PasswordProtected { get; }

    public bool Authorized { get; }

    public bool IsOwner { get; }

    public Guid OwnerUserId { get; }
}
