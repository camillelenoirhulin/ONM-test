// Lance la tâche planifiée : `npm run tick` (à brancher sur un cron toutes les 10 à 15 minutes).
import { runTick } from '../src/lib/tick';

runTick()
  .then((r) => {
    console.log('[tick]', JSON.stringify(r));
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
