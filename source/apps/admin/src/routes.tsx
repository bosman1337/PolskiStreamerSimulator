import type { ReactNode } from 'react';
import type { AdminRole } from '@pss/shared';
import { AccountPage } from './pages/AccountPage';
import { ChatMessagesPage } from './pages/ChatMessagesPage';
import { DashboardPage } from './pages/DashboardPage';
import { SituationsPage } from './pages/SituationsPage';
import { SponsorsPage } from './pages/SponsorsPage';
import { StatusesPage } from './pages/StatusesPage';
import { MaskedWordsPage } from './pages/MaskedWordsPage';
import { NicknamePhrasesPage } from './pages/NicknamePhrasesPage';
import { PlaceholderPage } from './pages/MessagePage';
import { PlaceholdersPage } from './pages/PlaceholdersPage';
import { RankingEntryPage } from './pages/RankingEntryPage';
import { RankingPage } from './pages/RankingPage';
import { SettingsPage } from './pages/SettingsPage';

export interface PanelRoute {
  path: string;
  /** In the menu. */
  label: string;
  /** Who may open it; the menu shows only these, and the screen checks it again. */
  roles: readonly AdminRole[];
  /** A screen reached from another one, not from the menu (it has a parameter). */
  hidden?: boolean;
  element: ReactNode;
}

const EVERYONE: readonly AdminRole[] = ['superadmin', 'admin'];
const SUPERADMIN: readonly AdminRole[] = ['superadmin'];

/** One list drives both the menu and the routes. Content screens are added here. */
export const PANEL_ROUTES: readonly PanelRoute[] = [
  { path: '/', label: 'Pulpit', roles: EVERYONE, element: <DashboardPage /> },
  {
    path: '/sytuacje',
    label: 'Sytuacje',
    roles: EVERYONE,
    element: <SituationsPage />,
  },
  {
    path: '/frazy-ksywek',
    label: 'Frazy do ksywek',
    roles: EVERYONE,
    element: <NicknamePhrasesPage />,
  },
  {
    path: '/wiadomosci-czatu',
    label: 'Wiadomości czatu',
    roles: EVERYONE,
    element: <ChatMessagesPage />,
  },
  {
    path: '/statusy',
    label: 'Statusy',
    roles: EVERYONE,
    element: <StatusesPage />,
  },
  {
    path: '/sponsorzy',
    label: 'Sponsorzy',
    roles: EVERYONE,
    element: <SponsorsPage />,
  },
  {
    path: '/zakazane-slowa',
    label: 'Zakazane słowa',
    roles: EVERYONE,
    element: <MaskedWordsPage />,
  },
  {
    path: '/zmienne',
    label: 'Zmienne w tekstach',
    roles: EVERYONE,
    element: <PlaceholdersPage />,
  },
  {
    path: '/ranking',
    label: 'Ranking',
    roles: EVERYONE,
    element: <RankingPage />,
  },
  {
    path: '/ranking/:id',
    label: 'Wpis rankingu',
    roles: EVERYONE,
    hidden: true,
    element: <RankingEntryPage />,
  },
  { path: '/konto', label: 'Konto', roles: EVERYONE, element: <AccountPage /> },
  {
    path: '/administratorzy',
    label: 'Administratorzy',
    roles: SUPERADMIN,
    element: <PlaceholderPage title="Administratorzy" />,
  },
  {
    path: '/ustawienia',
    label: 'Ustawienia gry',
    roles: SUPERADMIN,
    element: <SettingsPage />,
  },
];
