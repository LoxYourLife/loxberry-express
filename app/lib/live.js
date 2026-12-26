// Connection to the Express Manager: state of the server, measured values and log
import { reactive } from 'vue';
import { root } from './i18n';

const maxEntries = 1000;
const maxHistory = 90;
const retryAfter = 5000;

export const live = reactive({
  port: root().dataset.managerPort || '3301',
  connection: 'connecting', // connecting, open, lost, blocked
  status: null,
  pending: null, // command that is running
  telemetry: null,
  cpu: [],
  memory: [],
  logs: [],
  errorLogs: []
});

let socket = null;
let timer = null;

const units = { B: 1 / 1048576, KB: 1 / 1024, MB: 1, GB: 1024, TB: 1048576 };
const remember = (list, value) => {
  list.push(value);
  if (list.length > maxHistory) list.shift();
};

const setTelemetry = (telemetry) => {
  live.telemetry = telemetry;
  live.status = telemetry.status;
  live.pending = null;
  if (telemetry.status !== 'online') return;
  remember(live.cpu, telemetry.cpu);
  remember(live.memory, telemetry.memory.value * (units[telemetry.memory.unit] || 0));
};

// After a new connection the manager can send the last lines again
const same = (a, b) => a.date === b.date && a.plugin === b.plugin && a.message === b.message;
export const append = (list, entries) => {
  let overlap = Math.min(list.length, entries.length);
  while (overlap > 0 && !entries.slice(0, overlap).every((entry, i) => same(entry, list[list.length - overlap + i]))) overlap--;
  // A single equal line is a repeated message, not a repeated block
  if (overlap === entries.length && entries.length === 1) overlap = 0;
  list.push(...entries.slice(overlap));
  if (list.length > maxEntries) list.splice(0, list.length - maxEntries);
};

export const connect = (port = live.port) => {
  clearTimeout(timer);
  if (socket) {
    socket.onclose = null;
    socket.close();
  }
  live.port = port;
  try {
    socket = new WebSocket(`ws://${window.location.hostname}:${port}`);
  } catch {
    live.connection = 'blocked';
    return;
  }
  socket.onopen = () => (live.connection = 'open');
  socket.onclose = () => {
    live.connection = 'lost';
    live.pending = null;
    timer = setTimeout(() => connect(), retryAfter);
  };
  socket.onmessage = ({ data }) => {
    let message;
    try {
      message = JSON.parse(data);
    } catch {
      return;
    }
    if (message.telemetry) setTelemetry(message.telemetry);
    if (message.logs) append(live.logs, message.logs);
    if (message.errorLogs) append(live.errorLogs, message.errorLogs);
  };
};

export const send = (command) => {
  if (live.connection !== 'open') return;
  live.pending = command;
  socket.send(JSON.stringify({ command }));
};
