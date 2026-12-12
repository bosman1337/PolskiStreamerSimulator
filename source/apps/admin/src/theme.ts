import { createTheme } from '@mui/material/styles';

/**
 * The panel keeps MUI's standard look (docs/08-tech.md). The only choice is the
 * font: the system one, because the proxy's CSP allows fonts from this origin only.
 */
export const theme = createTheme({
  palette: { mode: 'light' },
  typography: {
    fontFamily: [
      '"Segoe UI"',
      'system-ui',
      '-apple-system',
      'Roboto',
      '"Helvetica Neue"',
      'Arial',
      'sans-serif',
    ].join(','),
  },
});
