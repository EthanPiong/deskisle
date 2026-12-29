import { spawnSync } from 'node:child_process';

export function findDocker(): string | null {
  const found = spawnSync('where.exe', ['docker.exe'], { encoding: 'utf8' }).stdout.split(/\r?\n/)[0];
  return process.env.TOPBAR_DOCKER || found || null;
}
