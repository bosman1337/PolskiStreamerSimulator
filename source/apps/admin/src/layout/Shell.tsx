import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Drawer from '@mui/material/Drawer';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import { NavLink, Route, Routes } from 'react-router';
import type { AdminSession } from '@pss/shared';
import { useAuth } from '../auth/useAuth';
import { ForbiddenPage, NotFoundPage } from '../pages/MessagePage';
import { ROLE_LABELS } from '../roles';
import { PANEL_ROUTES } from '../routes';

const DRAWER_WIDTH = 240;

/** The signed-in panel: top bar, a menu of the screens this role may open, content. */
export function Shell({ session }: { session: AdminSession }) {
  const { logout } = useAuth();
  const allowed = PANEL_ROUTES.filter(
    ({ roles, hidden }) => !hidden && roles.includes(session.role),
  );

  return (
    <Box sx={{ display: 'flex' }}>
      <Box
        component="a"
        href="#tresc"
        sx={{
          position: 'absolute',
          left: -9999,
          '&:focus': {
            left: 8,
            top: 8,
            zIndex: 2000,
            bgcolor: 'background.paper',
            p: 1,
          },
        }}
      >
        Przejdź do treści
      </Box>
      <AppBar position="fixed" sx={{ zIndex: (t) => t.zIndex.drawer + 1 }}>
        <Toolbar>
          <Typography variant="h6" component="p" sx={{ flexGrow: 1 }}>
            Panel administratora
          </Typography>
          <Typography sx={{ mr: 2 }}>
            {session.login} ({ROLE_LABELS[session.role]})
          </Typography>
          <Button color="inherit" onClick={() => void logout()}>
            Wyloguj
          </Button>
        </Toolbar>
      </AppBar>
      <Drawer
        variant="permanent"
        sx={{
          width: DRAWER_WIDTH,
          flexShrink: 0,
          '& .MuiDrawer-paper': {
            width: DRAWER_WIDTH,
            boxSizing: 'border-box',
          },
        }}
      >
        <Toolbar />
        <Box component="nav" aria-label="Menu panelu">
          <List>
            {allowed.map(({ path, label }) => (
              <ListItem key={path} disablePadding>
                <ListItemButton
                  component={NavLink}
                  to={path}
                  end={path === '/'}
                >
                  <ListItemText primary={label} />
                </ListItemButton>
              </ListItem>
            ))}
          </List>
        </Box>
      </Drawer>
      <Box component="main" id="tresc" tabIndex={-1} sx={{ flexGrow: 1, p: 3 }}>
        <Toolbar />
        <Routes>
          {PANEL_ROUTES.map(({ path, roles, element }) => (
            <Route
              key={path}
              path={path}
              element={
                roles.includes(session.role) ? element : <ForbiddenPage />
              }
            />
          ))}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Box>
    </Box>
  );
}
