using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Plugin.JellyChat.Api;

namespace Jellyfin.Plugin.JellyChat.Infrastructure;

/// <summary>
/// In-memory JellyChat room state and event store.
/// </summary>
public class JellyChatEventStore
{
    private const int MaxEventsPerGroup = 200;
    private const int MaxPlaybackEventsPerGroup = 50;
    private const int MaxFloatingReactionsPerGroup = 20;
    private const int MaxEmojiPerMessage = 20;
    private const int MaxUnlockFailures = 5;
    private const int PasswordSaltLength = 16;
    private const int PasswordHashLength = 32;
    private const int PasswordIterations = 100000;
    private const string TypingUpdateEventType = "typing.update";
    private const string DeletedQuote = "Deleted message";
    private const string MessageUpdateEventType = "message.update";
    private static readonly TimeSpan UnlockWindow = TimeSpan.FromMinutes(1);
    private static readonly TimeSpan TypingEventTtl = TimeSpan.FromSeconds(6);
    private readonly Dictionary<Guid, GroupRoomState> _rooms = [];
    private readonly object _syncLock = new object();
    private readonly Dictionary<string, (int Failures, DateTime WindowStart)> _unlockFailures = [];
    private readonly Func<string, byte[], byte[]> _passwordHasher;
    private readonly TimeProvider _timeProvider;
    private TaskCompletionSource _change = NewChangeSource();

    /// <summary>
    /// Initializes a new instance of the <see cref="JellyChatEventStore"/> class.
    /// </summary>
    public JellyChatEventStore()
        : this(HashPassword)
    {
    }

    internal JellyChatEventStore(Func<string, byte[], byte[]> passwordHasher, TimeProvider? timeProvider = null)
    {
        _passwordHasher = passwordHasher;
        _timeProvider = timeProvider ?? TimeProvider.System;
    }

    /// <summary>
    /// Gets a task that completes the next time any room changes. Capture it before reading room state to avoid missing a change.
    /// </summary>
    internal Task ChangeToken => _change.Task;

    internal void ReconcileActiveRooms(IReadOnlyList<JellyChatSyncPlayRoomSnapshot> activeRooms)
    {
        lock (_syncLock)
        {
            var activeGroupIds = activeRooms.Select(static room => room.GroupId).ToHashSet();
            foreach (Guid groupId in _rooms.Keys.Where(groupId => !activeGroupIds.Contains(groupId)).ToList())
            {
                DestroyRoom(groupId);
            }

            foreach (var room in activeRooms)
            {
                ReconcileRoomLocked(room);
            }
        }
    }

    internal JellyChatRoomAccessState ReconcileRoom(JellyChatSyncPlayRoomSnapshot room, string sessionId, Guid userId)
    {
        lock (_syncLock)
        {
            var state = ReconcileRoomLocked(room);
            return CreateAccessState(state, room, sessionId, userId);
        }
    }

    internal bool TryAddOrGet(
        JellyChatSyncPlayRoomSnapshot room,
        JellyChatEvent roomEvent,
        out JellyChatEvent storedEvent)
    {
        lock (_syncLock)
        {
            var state = ReconcileRoomLocked(room);
            if (!TryAuthorizeContentAccess(state, room, roomEvent.SessionId, roomEvent.UserId))
            {
                storedEvent = new JellyChatEvent();
                return false;
            }

            if (!string.IsNullOrWhiteSpace(roomEvent.ClientEventId))
            {
                var existing = state.Events.FirstOrDefault(stored =>
                    stored.UserId == roomEvent.UserId
                    && string.Equals(stored.ClientEventId, roomEvent.ClientEventId, StringComparison.Ordinal));
                if (existing is not null)
                {
                    storedEvent = Snapshot(existing);
                    return true;
                }
            }

            storedEvent = StoreLocked(state, roomEvent);
            return true;
        }
    }

    /// <summary>
    /// Adds a playback row that the server saw itself. It needs no room access, because the caller wrote none of it.
    /// </summary>
    /// <param name="room">The room snapshot.</param>
    /// <param name="roomEvent">The playback event.</param>
    internal void AddPlayback(JellyChatSyncPlayRoomSnapshot room, JellyChatEvent roomEvent)
    {
        lock (_syncLock)
        {
            StoreLocked(ReconcileRoomLocked(room), roomEvent);
        }
    }

    internal bool TryGetRecent(
        JellyChatSyncPlayRoomSnapshot room,
        string sessionId,
        Guid userId,
        long? afterSequence,
        int limit,
        out IReadOnlyList<JellyChatEvent> events)
    {
        lock (_syncLock)
        {
            var state = ReconcileRoomLocked(room);
            if (!TryAuthorizeContentAccess(state, room, sessionId, userId))
            {
                events = [];
                return false;
            }

            long cursor = afterSequence.GetValueOrDefault(0);
            PruneTyping(state);
            events = state.Events
                .Where(roomEvent => roomEvent.Sequence > cursor)
                .TakeLast(Math.Clamp(limit, 1, MaxEventsPerGroup))
                .Concat(state.UpdateByMessage.Values.Where(roomEvent => roomEvent.Sequence > cursor))
                .Concat(state.TypingBySession.Values.Where(roomEvent => roomEvent.Sequence > cursor))
                .OrderBy(static roomEvent => roomEvent.Sequence)
                .Select(Snapshot)
                .ToList();
            return true;
        }
    }

    /// <summary>
    /// Puts a person's emoji on a chat message or takes it off.
    /// </summary>
    /// <param name="room">The room snapshot.</param>
    /// <param name="sessionId">The caller's session.</param>
    /// <param name="user">The caller.</param>
    /// <param name="messageId">The message.</param>
    /// <param name="emoji">The emoji.</param>
    /// <param name="active">Whether the emoji should be on the message.</param>
    /// <param name="message">The message as it is now, or null when it is gone.</param>
    /// <returns>False when the caller may not write in the room.</returns>
    internal bool TrySetReaction(
        JellyChatSyncPlayRoomSnapshot room,
        string sessionId,
        JellyChatReactionUser user,
        Guid messageId,
        string emoji,
        bool active,
        out JellyChatEvent? message)
    {
        lock (_syncLock)
        {
            message = null;
            var state = ReconcileRoomLocked(room);
            if (!TryAuthorizeContentAccess(state, room, sessionId, user.UserId))
            {
                return false;
            }

            var stored = FindMessage(state, messageId);
            if (stored is null)
            {
                return true;
            }

            var reaction = stored.Reactions.FirstOrDefault(entry => string.Equals(entry.Emoji, emoji, StringComparison.Ordinal));
            bool present = reaction?.Users.Any(entry => entry.UserId == user.UserId) == true;
            if (present == active || (reaction is null && stored.Reactions.Count >= MaxEmojiPerMessage))
            {
                message = Snapshot(state.UpdateByMessage.GetValueOrDefault(messageId) ?? stored);
                return true;
            }

            if (reaction is null)
            {
                stored.Reactions = [.. stored.Reactions, new JellyChatReaction { Emoji = emoji, Users = [user] }];
            }
            else
            {
                JellyChatReactionUser[] users = active
                    ? [.. reaction.Users, user]
                    : [.. reaction.Users.Where(entry => entry.UserId != user.UserId)];
                stored.Reactions =
                [
                    .. stored.Reactions
                        .Select(entry => ReferenceEquals(entry, reaction) ? new JellyChatReaction { Emoji = emoji, Users = users } : entry)
                        .Where(static entry => entry.Users.Count > 0)
                ];
            }

            message = StoreUpdateLocked(state, stored);
            return true;
        }
    }

    /// <summary>
    /// Changes a chat message, or deletes it when there is no new text. Quotes of it in replies change too.
    /// </summary>
    /// <param name="room">The room snapshot.</param>
    /// <param name="sessionId">The caller's session.</param>
    /// <param name="userId">The caller.</param>
    /// <param name="messageId">The message.</param>
    /// <param name="text">The new text, or null to delete.</param>
    /// <param name="message">The message as it is now, or null when it is gone.</param>
    /// <returns>False when the caller may not change this message.</returns>
    internal bool TryChangeMessage(
        JellyChatSyncPlayRoomSnapshot room,
        string sessionId,
        Guid userId,
        Guid messageId,
        string? text,
        out JellyChatEvent? message)
    {
        lock (_syncLock)
        {
            message = null;
            var state = ReconcileRoomLocked(room);
            if (!TryAuthorizeContentAccess(state, room, sessionId, userId))
            {
                return false;
            }

            var stored = FindMessage(state, messageId);
            if (stored is null)
            {
                return true;
            }

            bool mine = stored.UserId == userId;
            bool allowed = text is null ? mine || IsOwner(state, userId) : mine && stored.Gif is null;
            if (!allowed)
            {
                return false;
            }

            stored.Text = text;
            stored.Edited = text is not null;
            if (text is null)
            {
                stored.Deleted = true;
                stored.Gif = null;
                stored.ReplyTo = null;
                stored.Reactions = [];
            }

            message = StoreUpdateLocked(state, stored);
            foreach (var reply in state.Events.Where(roomEvent => IsReplyTo(roomEvent, messageId)).ToList())
            {
                reply.ReplyTo!.MessagePreview = Quote(stored);
                StoreUpdateLocked(state, reply);
            }

            return true;
        }
    }

    /// <summary>
    /// Returns true when a session has exhausted its recent password guess limit, including pending guesses.
    /// </summary>
    /// <param name="sessionId">The Jellyfin session id.</param>
    /// <returns>Whether further guesses should be refused.</returns>
    internal bool IsUnlockThrottled(string sessionId)
    {
        lock (_syncLock)
        {
            PruneUnlockFailures(_timeProvider.GetUtcNow().UtcDateTime);
            return _unlockFailures.TryGetValue(sessionId, out var entry)
                && entry.Failures >= MaxUnlockFailures;
        }
    }

    internal bool TryUnlock(
        JellyChatSyncPlayRoomSnapshot room,
        string sessionId,
        Guid userId,
        string password,
        out JellyChatRoomAccessState accessState)
    {
        GroupRoomState passwordState;
        byte[] passwordSalt;
        byte[] expectedHash;
        long passwordRevision;
        lock (_syncLock)
        {
            DateTime now = _timeProvider.GetUtcNow().UtcDateTime;
            PruneUnlockFailures(now);
            var state = ReconcileRoomLocked(room);
            if (!IsActiveParticipant(state, room, sessionId, userId))
            {
                accessState = CreateAccessState(state, room, sessionId, userId);
                return false;
            }

            if (!state.PasswordProtected || IsOwner(state, userId))
            {
                state.AuthorizedSessions.Add(sessionId);
                accessState = CreateAccessState(state, room, sessionId, userId);
                return true;
            }

            _unlockFailures.TryGetValue(sessionId, out var entry);
            if (entry.Failures >= MaxUnlockFailures)
            {
                accessState = CreateAccessState(state, room, sessionId, userId);
                return false;
            }

            // Reserve a guess before hashing so concurrent attempts share the limit.
            _unlockFailures[sessionId] = (entry.Failures + 1, entry.Failures == 0 ? now : entry.WindowStart);
            passwordState = state;
            passwordSalt = state.PasswordSalt!.ToArray();
            expectedHash = state.PasswordHash!.ToArray();
            passwordRevision = state.PasswordRevision;
        }

        byte[]? submittedHash = null;
        try
        {
            submittedHash = _passwordHasher(password, passwordSalt);
            lock (_syncLock)
            {
                if (!_rooms.TryGetValue(room.GroupId, out var currentState)
                    || !ReferenceEquals(currentState, passwordState))
                {
                    accessState = NoAccessState();
                    return false;
                }

                if (!IsActiveParticipant(currentState, room, sessionId, userId))
                {
                    accessState = CreateAccessState(currentState, room, sessionId, userId);
                    return false;
                }

                if (!currentState.PasswordProtected || IsOwner(currentState, userId))
                {
                    currentState.AuthorizedSessions.Add(sessionId);
                    accessState = CreateAccessState(currentState, room, sessionId, userId);
                    return true;
                }

                if (currentState.PasswordRevision != passwordRevision)
                {
                    accessState = CreateAccessState(currentState, room, sessionId, userId);
                    return false;
                }

                bool matched = CryptographicOperations.FixedTimeEquals(submittedHash, expectedHash);
                if (matched)
                {
                    currentState.AuthorizedSessions.Add(sessionId);
                    _unlockFailures.Remove(sessionId);
                }

                accessState = CreateAccessState(currentState, room, sessionId, userId);
                return matched;
            }
        }
        finally
        {
            CryptographicOperations.ZeroMemory(passwordSalt);
            CryptographicOperations.ZeroMemory(expectedHash);
            if (submittedHash is not null)
            {
                CryptographicOperations.ZeroMemory(submittedHash);
            }
        }
    }

    internal bool TrySetPassword(
        JellyChatSyncPlayRoomSnapshot room,
        string sessionId,
        Guid userId,
        string password,
        out JellyChatRoomAccessState accessState)
    {
        if (string.IsNullOrEmpty(password))
        {
            lock (_syncLock)
            {
                var currentState = ReconcileRoomLocked(room);
                accessState = CreateAccessState(currentState, room, sessionId, userId);
                return false;
            }
        }

        GroupRoomState passwordState;
        long passwordRevision;
        lock (_syncLock)
        {
            var state = ReconcileRoomLocked(room);
            if (!IsActiveParticipant(state, room, sessionId, userId) || !IsOwner(state, userId))
            {
                accessState = CreateAccessState(state, room, sessionId, userId);
                return false;
            }

            passwordState = state;
            passwordRevision = state.PasswordRevision;
        }

        byte[] salt = RandomNumberGenerator.GetBytes(PasswordSaltLength);
        byte[]? hash = null;
        bool passwordStored = false;
        try
        {
            hash = _passwordHasher(password, salt);
            lock (_syncLock)
            {
                if (!_rooms.TryGetValue(room.GroupId, out var currentState)
                    || !ReferenceEquals(currentState, passwordState))
                {
                    accessState = NoAccessState();
                    return false;
                }

                if (!IsActiveParticipant(currentState, room, sessionId, userId) || !IsOwner(currentState, userId))
                {
                    accessState = CreateAccessState(currentState, room, sessionId, userId);
                    return false;
                }

                if (currentState.PasswordRevision != passwordRevision)
                {
                    accessState = CreateAccessState(currentState, room, sessionId, userId);
                    return false;
                }

                ClearPassword(currentState);
                currentState.PasswordSalt = salt;
                currentState.PasswordHash = hash;
                currentState.PasswordRevision += 1;
                passwordStored = true;
                AuthorizeOwnerSessions(currentState);
                accessState = CreateAccessState(currentState, room, sessionId, userId);
                return true;
            }
        }
        finally
        {
            if (!passwordStored)
            {
                CryptographicOperations.ZeroMemory(salt);
                if (hash is not null)
                {
                    CryptographicOperations.ZeroMemory(hash);
                }
            }
        }
    }

    internal bool TryDisablePassword(
        JellyChatSyncPlayRoomSnapshot room,
        string sessionId,
        Guid userId,
        out JellyChatRoomAccessState accessState)
    {
        lock (_syncLock)
        {
            var state = ReconcileRoomLocked(room);
            if (!IsActiveParticipant(state, room, sessionId, userId) || !IsOwner(state, userId))
            {
                accessState = CreateAccessState(state, room, sessionId, userId);
                return false;
            }

            ClearPassword(state);
            state.PasswordRevision += 1;
            accessState = CreateAccessState(state, room, sessionId, userId);
            return true;
        }
    }

    private static bool IsPlayback(JellyChatEvent roomEvent) => roomEvent.Type.StartsWith("playback.", StringComparison.Ordinal);

    private JellyChatEvent StoreLocked(GroupRoomState state, JellyChatEvent roomEvent)
    {
        var addedEvent = Snapshot(roomEvent);
        // The quote comes from the stored message, so a reply cannot bring back deleted text.
        if (state.Events.Find(stored => IsReplyTo(addedEvent, stored.Id)) is { } quoted)
        {
            addedEvent.ReplyTo!.MessagePreview = Quote(quoted);
        }

        addedEvent.Id = Guid.NewGuid();
        addedEvent.Sequence = state.NextSequence;
        addedEvent.CreatedAtUtc = DateTime.UtcNow;
        state.NextSequence += 1;

        if (string.Equals(addedEvent.Type, TypingUpdateEventType, StringComparison.Ordinal))
        {
            state.TypingBySession[addedEvent.SessionId] = addedEvent;
            PruneTyping(state);
        }
        else
        {
            state.Events.Add(addedEvent);
            // Skipping around a movie and tapping emoji write many rows. They must not push the chat out.
            TrimKind(state.Events, IsPlayback, MaxPlaybackEventsPerGroup);
            TrimKind(state.Events, IsFloatingReaction, MaxFloatingReactionsPerGroup);
            while (state.Events.Count > MaxEventsPerGroup)
            {
                state.UpdateByMessage.Remove(state.Events[0].Id);
                state.Events.RemoveAt(0);
            }
        }

        SignalChange();
        return Snapshot(addedEvent);
    }

    private static JellyChatEvent? FindMessage(GroupRoomState state, Guid messageId)
    {
        return state.Events.Find(roomEvent => roomEvent.Id == messageId && !roomEvent.Deleted && string.Equals(roomEvent.Type, "chat.message", StringComparison.Ordinal));
    }

    private static bool IsReplyTo(JellyChatEvent roomEvent, Guid messageId) => Guid.TryParse(roomEvent.ReplyTo?.EventId, out Guid quoted) && quoted == messageId;

    private static string Quote(JellyChatEvent message) => message.Deleted ? DeletedQuote : JellyChatEventValidator.CreatePreview(message.Text ?? string.Empty);

    private static bool IsFloatingReaction(JellyChatEvent roomEvent) => string.Equals(roomEvent.Type, "reaction.emoji", StringComparison.Ordinal);

    private static void TrimKind(List<JellyChatEvent> events, Predicate<JellyChatEvent> kind, int max)
    {
        if (events.Count(roomEvent => kind(roomEvent)) > max)
        {
            events.RemoveAt(events.FindIndex(kind));
        }
    }

    /// <summary>
    /// Announces a changed message. The message keeps its place in the chat, and only its newest update is kept.
    /// </summary>
    private JellyChatEvent StoreUpdateLocked(GroupRoomState state, JellyChatEvent message)
    {
        var update = Snapshot(message);
        update.Type = MessageUpdateEventType;
        update.Sequence = state.NextSequence;
        update.ClientEventId = null;
        state.NextSequence += 1;
        state.UpdateByMessage[message.Id] = update;
        SignalChange();
        return Snapshot(update);
    }

    private void PruneUnlockFailures(DateTime now)
    {
        foreach (string sessionId in _unlockFailures
            .Where(entry => now - entry.Value.WindowStart >= UnlockWindow)
            .Select(static entry => entry.Key)
            .ToList())
        {
            _unlockFailures.Remove(sessionId);
        }
    }

    private static byte[] HashPassword(string password, byte[] salt)
    {
        return Rfc2898DeriveBytes.Pbkdf2(
            password,
            salt,
            PasswordIterations,
            HashAlgorithmName.SHA256,
            PasswordHashLength);
    }

    private static void ClearPassword(GroupRoomState state)
    {
        if (state.PasswordHash is not null)
        {
            CryptographicOperations.ZeroMemory(state.PasswordHash);
        }

        if (state.PasswordSalt is not null)
        {
            CryptographicOperations.ZeroMemory(state.PasswordSalt);
        }

        state.PasswordHash = null;
        state.PasswordSalt = null;
    }

    private void DestroyRoom(Guid groupId)
    {
        if (!_rooms.Remove(groupId, out var state))
        {
            return;
        }

        ClearPassword(state);
        state.AuthorizedSessions.Clear();
        state.Participants.Clear();
        state.Events.Clear();
        state.TypingBySession.Clear();
        state.UpdateByMessage.Clear();
    }

    private GroupRoomState ReconcileRoomLocked(JellyChatSyncPlayRoomSnapshot room)
    {
        if (!_rooms.TryGetValue(room.GroupId, out var state))
        {
            state = new GroupRoomState(room.GroupId);
            _rooms[room.GroupId] = state;
        }

        state.GroupName = room.GroupName;
        var activeSessionIds = room.Participants.Select(static participant => participant.SessionId).ToHashSet(StringComparer.Ordinal);
        var replacedSessionIds = room.Participants
            .Where(participant => state.Participants.TryGetValue(participant.SessionId, out var existing)
                && (existing.UserId != participant.UserId
                    || !ReferenceEquals(existing.MembershipIdentity, participant.MembershipIdentity)))
            .Select(static participant => participant.SessionId)
            .ToHashSet(StringComparer.Ordinal);
        foreach (string departedSessionId in state.Participants.Keys
            .Where(sessionId => !activeSessionIds.Contains(sessionId) || replacedSessionIds.Contains(sessionId))
            .ToList())
        {
            state.Participants.Remove(departedSessionId);
            state.AuthorizedSessions.Remove(departedSessionId);
            state.TypingBySession.Remove(departedSessionId);
        }

        TransferOwnershipIfNeeded(state);

        foreach (var participant in room.Participants)
        {
            if (state.Participants.TryGetValue(participant.SessionId, out var existing))
            {
                existing.UserName = participant.UserName;
                continue;
            }

            state.Participants.Remove(participant.SessionId);
            state.AuthorizedSessions.Remove(participant.SessionId);
            state.NextJoinOrder += 1;
            state.Participants[participant.SessionId] = new RoomParticipantState(
                participant.SessionId,
                participant.UserId,
                participant.UserName,
                participant.MembershipIdentity,
                state.NextJoinOrder);
        }

        if (state.Participants.Count == 0)
        {
            DestroyRoom(room.GroupId);
            return state;
        }

        TransferOwnershipIfNeeded(state);

        AuthorizeOwnerSessions(state);
        return state;
    }

    private static void AuthorizeOwnerSessions(GroupRoomState state)
    {
        foreach (var participant in state.Participants.Values.Where(participant => participant.UserId == state.OwnerUserId))
        {
            state.AuthorizedSessions.Add(participant.SessionId);
        }
    }

    private static void TransferOwnershipIfNeeded(GroupRoomState state)
    {
        if (state.OwnerUserId != Guid.Empty
            && state.Participants.Values.Any(participant => participant.UserId == state.OwnerUserId))
        {
            return;
        }

        state.OwnerUserId = state.Participants.Values
            .OrderBy(static participant => participant.JoinOrder)
            .Select(static participant => participant.UserId)
            .FirstOrDefault();
    }

    private static bool TryAuthorizeContentAccess(
        GroupRoomState state,
        JellyChatSyncPlayRoomSnapshot room,
        string sessionId,
        Guid userId)
    {
        if (!IsActiveParticipant(state, room, sessionId, userId))
        {
            return false;
        }

        if (!state.PasswordProtected || IsOwner(state, userId))
        {
            state.AuthorizedSessions.Add(sessionId);
            return true;
        }

        return state.AuthorizedSessions.Contains(sessionId);
    }

    private static bool IsActiveParticipant(
        GroupRoomState state,
        JellyChatSyncPlayRoomSnapshot room,
        string sessionId,
        Guid userId)
    {
        var roomParticipant = room.Participants.FirstOrDefault(participant =>
            string.Equals(participant.SessionId, sessionId, StringComparison.Ordinal)
            && participant.UserId == userId);
        return roomParticipant is not null
            && state.Participants.TryGetValue(sessionId, out var participant)
            && participant.UserId == userId
            && ReferenceEquals(participant.MembershipIdentity, roomParticipant.MembershipIdentity);
    }

    private static bool IsOwner(GroupRoomState state, Guid userId)
    {
        return userId != Guid.Empty && state.OwnerUserId == userId;
    }

    private static JellyChatRoomAccessState CreateAccessState(
        GroupRoomState state,
        JellyChatSyncPlayRoomSnapshot room,
        string sessionId,
        Guid userId)
    {
        bool isActiveParticipant = IsActiveParticipant(state, room, sessionId, userId);
        bool isOwner = isActiveParticipant && IsOwner(state, userId);
        return new JellyChatRoomAccessState(
            state.PasswordProtected,
            isActiveParticipant
                && (!state.PasswordProtected || isOwner || state.AuthorizedSessions.Contains(sessionId)),
            isOwner,
            state.OwnerUserId);
    }

    private static JellyChatRoomAccessState NoAccessState()
    {
        return new JellyChatRoomAccessState(false, false, false, Guid.Empty);
    }

    private static void PruneTyping(GroupRoomState state)
    {
        var cutoff = DateTime.UtcNow - TypingEventTtl;
        foreach (string sessionId in state.TypingBySession
            .Where(pair => pair.Value.CreatedAtUtc < cutoff)
            .Select(static pair => pair.Key)
            .ToList())
        {
            state.TypingBySession.Remove(sessionId);
        }
    }

    private static JellyChatEvent Snapshot(JellyChatEvent source)
    {
        return new JellyChatEvent
        {
            Id = source.Id,
            Sequence = source.Sequence,
            GroupId = source.GroupId,
            Type = source.Type,
            UserId = source.UserId,
            UserName = source.UserName,
            SessionId = source.SessionId,
            CreatedAtUtc = source.CreatedAtUtc,
            Text = source.Text,
            Gif = source.Gif,
            ReplyTo = SnapshotReplyTarget(source.ReplyTo),
            Emoji = source.Emoji,
            Reactions = source.Reactions,
            Edited = source.Edited,
            Deleted = source.Deleted,
            PlaybackAction = source.PlaybackAction,
            ToPositionTicks = source.ToPositionTicks,
            PositionSeconds = source.PositionSeconds,
            ItemId = source.ItemId,
            ItemName = source.ItemName,
            ClientEventId = source.ClientEventId,
            IsTyping = source.IsTyping
        };
    }

    private static JellyChatReplyTarget? SnapshotReplyTarget(JellyChatReplyTarget? source)
    {
        if (source is null)
        {
            return null;
        }

        return new JellyChatReplyTarget
        {
            EventId = source.EventId,
            UserId = source.UserId,
            UserName = source.UserName,
            MessagePreview = source.MessagePreview,
            CreatedAt = source.CreatedAt
        };
    }

    private static TaskCompletionSource NewChangeSource() => new(TaskCreationOptions.RunContinuationsAsynchronously);

    private void SignalChange()
    {
        TaskCompletionSource previous = Interlocked.Exchange(ref _change, NewChangeSource());
        previous.TrySetResult();
    }

    private sealed class GroupRoomState
    {
        public GroupRoomState(Guid groupId)
        {
            GroupId = groupId;
        }

        public Guid GroupId { get; }

        public string GroupName { get; set; } = string.Empty;

        public Guid OwnerUserId { get; set; }

        public long NextJoinOrder { get; set; }

        public long NextSequence { get; set; } = 1;

        public byte[]? PasswordSalt { get; set; }

        public byte[]? PasswordHash { get; set; }

        public long PasswordRevision { get; set; }

        public bool PasswordProtected => PasswordHash is not null && PasswordSalt is not null;

        public Dictionary<string, RoomParticipantState> Participants { get; } = new(StringComparer.Ordinal);

        public HashSet<string> AuthorizedSessions { get; } = new(StringComparer.Ordinal);

        public List<JellyChatEvent> Events { get; } = [];

        public Dictionary<string, JellyChatEvent> TypingBySession { get; } = new(StringComparer.Ordinal);

        public Dictionary<Guid, JellyChatEvent> UpdateByMessage { get; } = [];
    }

    private sealed class RoomParticipantState
    {
        public RoomParticipantState(string sessionId, Guid userId, string userName, object membershipIdentity, long joinOrder)
        {
            SessionId = sessionId;
            UserId = userId;
            UserName = userName;
            MembershipIdentity = membershipIdentity;
            JoinOrder = joinOrder;
        }

        public string SessionId { get; }

        public Guid UserId { get; }

        public string UserName { get; set; }

        public object MembershipIdentity { get; }

        public long JoinOrder { get; }
    }
}
