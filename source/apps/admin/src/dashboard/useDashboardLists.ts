import {
  ADMIN_CONTENT_PATHS,
  ADMIN_SITUATIONS_PATH,
  type AdminChatMessage,
  type AdminMaskedWord,
  type AdminNicknamePhrase,
  type AdminSituationSummary,
  type AdminSponsor,
  type AdminStatus,
} from '@pss/shared';
import { useContentList } from '../content/useContentCalls';

/**
 * The six lists the dashboard counts from, each loaded on its own: one that fails does not
 * hide the others, and has its own "try again". Each list is whole and holds the hidden
 * items (docs/21-admin-situations.md); there is no call of the dashboard's own.
 */
export function useDashboardLists() {
  return {
    situations: useContentList<AdminSituationSummary>(ADMIN_SITUATIONS_PATH),
    statuses: useContentList<AdminStatus>(ADMIN_CONTENT_PATHS.statuses),
    sponsors: useContentList<AdminSponsor>(ADMIN_CONTENT_PATHS.sponsors),
    nicknamePhrases: useContentList<AdminNicknamePhrase>(
      ADMIN_CONTENT_PATHS.nicknamePhrases,
    ),
    chatMessages: useContentList<AdminChatMessage>(
      ADMIN_CONTENT_PATHS.chatMessages,
    ),
    maskedWords: useContentList<AdminMaskedWord>(
      ADMIN_CONTENT_PATHS.maskedWords,
    ),
  };
}

export type DashboardLists = ReturnType<typeof useDashboardLists>;
