// Entry point: create app, register screens, route.
import { createApp, setRenderer } from './ui/app.js';
import { savesScreen, dashboardScreen, leagueScreen, teamScreen } from './ui/screens.js';
import { matchScreen } from './ui/matchScreen.js';

const root = document.getElementById('app');
const app = createApp(root);

function render(app) {
  switch (app.route) {
    case 'saves': return savesScreen(app);
    case 'dashboard': return app.save ? dashboardScreen(app) : savesScreen(app);
    case 'league': return app.save ? leagueScreen(app) : savesScreen(app);
    case 'team': return app.save ? teamScreen(app) : savesScreen(app);
    case 'match': return app.save ? matchScreen(app) : savesScreen(app);
    default: return savesScreen(app);
  }
}

setRenderer(render);
app.go('saves');
