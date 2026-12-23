using Jellyfin.Plugin.JellyChat.Infrastructure;
using MediaBrowser.Model.SyncPlay;

namespace Jellyfin.Plugin.JellyChat.Tests;

public sealed class JellyChatSyncPlayActionFilterTests
{
    private static readonly Guid Entry = Guid.NewGuid();
    private static readonly Guid Item = Guid.NewGuid();

    [Theory]
    [InlineData("SyncPlayPause", "pause")]
    [InlineData("SyncPlayUnpause", "play")]
    [InlineData("SyncPlaySeek", "seek")]
    [InlineData("SyncPlaySetNewQueue", "start")]
    [InlineData("SyncPlayNextItem", "next")]
    [InlineData("SyncPlayPing", null)]
    [InlineData("SyncPlayBuffering", null)]
    public void OnlyCommandsPeopleSendBecomeRows(string actionName, string? expected)
    {
        Assert.Equal(expected, JellyChatSyncPlayActionFilter.ToPlaybackAction(actionName));
    }

    [Theory]
    [InlineData("pause", GroupStateType.Playing, true)]
    [InlineData("pause", GroupStateType.Waiting, true)]
    [InlineData("pause", GroupStateType.Paused, false)]
    [InlineData("play", GroupStateType.Paused, true)]
    [InlineData("play", GroupStateType.Playing, false)]
    [InlineData("seek", GroupStateType.Playing, true)]
    public void CommandsThatChangeNothingLeaveNoRow(string action, GroupStateType before, bool expected)
    {
        Assert.Equal(expected, JellyChatSyncPlayActionFilter.TookEffect(action, Playback(before, Entry), Playback(GroupStateType.Paused, Entry)));
    }

    [Fact]
    public void NextOnlyCountsWhenTheQueueMoved()
    {
        var before = Playback(GroupStateType.Playing, Entry);

        Assert.True(JellyChatSyncPlayActionFilter.TookEffect("next", before, Playback(GroupStateType.Waiting, Guid.NewGuid())));
        Assert.False(JellyChatSyncPlayActionFilter.TookEffect("next", before, before));
    }

    [Fact]
    public void NothingPlayingLeavesNoRow()
    {
        Assert.False(JellyChatSyncPlayActionFilter.TookEffect("pause", null, null));
        Assert.False(JellyChatSyncPlayActionFilter.TookEffect("seek", null, new JellyChatSyncPlayPlayback(GroupStateType.Idle, Guid.Empty, Guid.Empty, 0)));
    }

    private static JellyChatSyncPlayPlayback Playback(GroupStateType state, Guid entry) => new(state, entry, Item, 0);
}
