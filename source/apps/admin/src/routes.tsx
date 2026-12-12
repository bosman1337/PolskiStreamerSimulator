import type { ReactNode } from 'react';
import type { AdminRole } from '@pss/shared';
import { AccountPage } from './pages/AccountPage';
import { DashboardPage } from './pages/DashboardPage';
import { PlaceholderPage } from './pages/MessagePage';

export interface PanelRoute {
  path: string;
  /** In the menu. */
  label: string;
  /** Who may open it; the menu shows only these, and the screen checks it again. */
  roles: readonly AdminRole[];
  element: ReactNode;
}

const EVERYONE: readonly AdminRole[] = ['superadmin', 'admin'];
const SUPERADMIN: readonly AdminRole[] = ['superadmin'];

/** One list drives both the menu and the routes. Content screens are added here. */
export const PANEL_ROUTES: readonly PanelRoute[] = [
  { path: '/', label: 'Pulpit', roles: EVERYONE, element: <DashboardPage /> },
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
    element: <PlaceholderPage title="Ustawienia gry" />,
  },
];
