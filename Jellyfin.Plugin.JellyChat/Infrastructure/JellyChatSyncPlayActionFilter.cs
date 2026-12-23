using System;
using System.Threading.Tasks;
using Jellyfin.Plugin.JellyChat.Api;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.SyncPlay;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.JellyChat.Infrastructure;

/// <summary>
/// Adds a playback row to the room when Jellyfin carries out a SyncPlay command, so the row names the person who sent it.
/// </summary>
public sealed class JellyChatSyncPlayActionFilter : IAsyncActionFilter
{
    private readonly JellyChatCallerResolver _callerResolver;
    private readonly JellyChatEventStore _eventStore;
    private readonly ILibraryManager _libraryManager;
    private readonly ILogger<JellyChatSyncPlayActionFilter> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="JellyChatSyncPlayActionFilter"/> class.
    /// </summary>
    /// <param name="callerResolver">Resolves the caller and their room.</param>
    /// <param name="eventStore">The in-memory event store.</param>
    /// <param name="libraryManager">The Jellyfin library manager.</param>
    /// <param name="logger">The logger.</param>
    public JellyChatSyncPlayActionFilter(
        JellyChatCallerResolver callerResolver,
        JellyChatEventStore eventStore,
        ILibraryManager libraryManager,
        ILogger<JellyChatSyncPlayActionFilter> logger)
    {
        _callerResolver = callerResolver;
        _eventStore = eventStore;
        _libraryManager = libraryManager;
        _logger = logger;
    }

    /// <inheritdoc />
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        string? action = context.ActionDescriptor is ControllerActionDescriptor { ControllerName: "SyncPlay" } descriptor
            ? ToPlaybackAction(descriptor.ActionName)
            : null;
        if (action is null || !TryResolve(context, out var before))
        {
            await next().ConfigureAwait(false);
            return;
        }

        var executed = await next().ConfigureAwait(false);
        if (executed.Exception is not null
            || !TryResolve(context, out var after)
            || !TookEffect(action, before.Room?.Playback, after.Room?.Playback))
        {
            return;
        }

        var playback = after.Room!.Playback!;
        _eventStore.AddPlayback(after.Room, new JellyChatEvent
        {
            GroupId = after.Room.GroupId,
            Type = "playback." + action,
            UserId = after.UserId,
            UserName = _callerResolver.ResolveSenderName(after.UserId, after.Session),
            SessionId = after.Session.Id,
            PlaybackAction = action,
            ToPositionTicks = playback.PositionTicks,
            ItemId = playback.ItemId.ToString("N"),
            ItemName = ItemName(_libraryManager.GetItemById(playback.ItemId))
        });
    }

    internal static string? ToPlaybackAction(string actionName) => actionName switch
    {
        "SyncPlayPause" => "pause",
        "SyncPlayUnpause" => "play",
        "SyncPlaySeek" => "seek",
        "SyncPlaySetNewQueue" => "start",
        "SyncPlaySetPlaylistItem" or "SyncPlayNextItem" or "SyncPlayPreviousItem" => "next",
        _ => null
    };

    internal static bool TookEffect(string action, JellyChatSyncPlayPlayback? before, JellyChatSyncPlayPlayback? after)
    {
        if (after is null || after.ItemId == Guid.Empty)
        {
            return false;
        }

        return action switch
        {
            "pause" => before?.State != GroupStateType.Paused,
            "play" => before?.State != GroupStateType.Playing,
            // Every client asks for the next episode when one ends. Jellyfin only acts on the first request.
            "next" => before?.PlaylistItemId != after.PlaylistItemId,
            _ => true
        };
    }

    private static string? ItemName(BaseItem? item) => item is Episode episode && !string.IsNullOrEmpty(episode.SeriesName)
        ? $"{episode.SeriesName}: {episode.Name}"
        : item?.Name;

    private bool TryResolve(ActionExecutingContext context, out JellyChatCaller caller)
    {
        try
        {
            return _callerResolver.TryResolve(context.HttpContext.User, context.HttpContext.Request.Headers, null, out caller, out _, out _)
                && caller.Room is not null;
        }
        catch (Exception ex)
        {
            // This runs inside Jellyfin's own request. A Jellyfin version we cannot read must not break its playback.
            _logger.LogWarning(ex, "JellyChat could not read the SyncPlay group, so this command gets no playback row.");
            caller = default!;
            return false;
        }
    }
}
