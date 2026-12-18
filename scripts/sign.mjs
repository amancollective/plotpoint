// Signs a chart link so a server with PLOTPOINT_SECRET set will draw it.
//   PLOTPOINT_SECRET=your-secret node scripts/sign.mjs "https://charts.example.com/chart?type=bar&data=1,2,3"
import { signUrl } from '../src/sign.js';

const url = process.argv[2];
const secret = process.env.PLOTPOINT_SECRET;
if (!url || !secret) {
  console.error('Usage: PLOTPOINT_SECRET=your-secret node scripts/sign.mjs "https://your-server/chart?type=bar&data=1,2,3"');
  process.exit(1);
}
try { console.log(signUrl(url, secret)); } catch { console.error('That doesn\'t look like a full link. Start it with https://'); process.exit(1); }
