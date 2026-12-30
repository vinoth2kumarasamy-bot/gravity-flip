import { parentPort, workerData } from 'node:worker_threads';
import { makeEngine } from './engine.js';
const e = makeEngine(workerData.html);
parentPort.postMessage({ ready: true, version: e.version, names: e.names });
parentPort.on('message', ({ id, cfg, ev, n }) => { try { parentPort.postMessage({ id, res: e.replay(cfg, ev, n) }); } catch (x) { parentPort.postMessage({ id, err: String(x.message) }); } });
