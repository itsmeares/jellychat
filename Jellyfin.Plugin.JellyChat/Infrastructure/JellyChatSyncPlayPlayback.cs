using System;
using MediaBrowser.Model.SyncPlay;

namespace Jellyfin.Plugin.JellyChat.Infrastructure;

/// <summary>
/// What a SyncPlay group is playing right now.
/// </summary>
/// <param name="State">The group state.</param>
/// <param name="PlaylistItemId">The queue entry being played.</param>
/// <param name="ItemId">The library item being played.</param>
/// <param name="PositionTicks">The group position from the last state change.</param>
internal sealed record JellyChatSyncPlayPlayback(GroupStateType State, Guid PlaylistItemId, Guid ItemId, long PositionTicks);
