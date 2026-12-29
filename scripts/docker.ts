import { spawnSync } from 'node:child_process';

function findProgram(name: string, override: string | undefined): string | null {
  const found = spawnSync('where.exe', [name], { encoding: 'utf8' }).stdout.split(/\r?\n/)[0];
  return override || found || null;
}

export const findDocker = () => findProgram('docker.exe', process.env.TOPBAR_DOCKER);
export const findCswap = () => findProgram('cswap.exe', process.env.TOPBAR_CSWAP);
