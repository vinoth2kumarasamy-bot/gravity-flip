import { solve } from '../helpers.js'; console.log(JSON.stringify(Object.fromEntries(process.argv.slice(2).map((l) => [l, solve(+l)])))); process.exit(0);
