// Chats data layer, split by responsibility. Import from '@/lib/chats/api' as before.
export { mapPlanStatusToUi, asActivityType } from './shared'
export { setCachedUserId, getCachedUserId, clearUserIdCache, getChatListCache, subscribeChatList, setChatListCache, clearChatListCache, getMessagesCacheMeta, getMessagesCache, setMessagesCache, clearMessagesCache, type MessagesCacheMeta } from './cache'
export { resolveMessagePreview, formatTimestampLabel, mapRealtimeMessageToChatMessage, type ThreadMessageInsert } from './mappers'
export { subscribeToChatPreviews, subscribeToThreadMessages, subscribeToThreadParticipants, subscribeToMembershipChanges, type ThreadParticipantChange } from './realtime'
export { countPendingRequests, fetchPlanMeta, fetchChatList, archiveChat, unarchiveChat } from './chatList'
export { prefetchMessages, fetchMessagesPage, sendMessage, insertSystemMessage, type MessagesPage } from './messages'
export { fetchParticipants, fetchPlanMaxSpots, fetchJoinRequests, fetchParticipantProfile, removeMember, type JoinRequest } from './members'
