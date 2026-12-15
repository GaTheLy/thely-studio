import { contextBridge } from 'electron';

// Minimal bridge stub for P2.1. P2.2 adds `call`, `on`, and `today`.
contextBridge.exposeInMainWorld('cde', {
  platform: process.platform,
});
