export interface Usage {
  microphone: string[];
  camera: string[];
}

export function readUsage(line: string): Usage | null {
  try {
    const { using } = JSON.parse(line) ?? {};
    if (!Array.isArray(using)) return null;
    const programs = (device: string): string[] => using.filter(entry => entry?.device === device && typeof entry.program === 'string' && entry.program !== '').map(entry => entry.program);
    return { microphone: programs('microphone'), camera: programs('camera') };
  } catch {
    return null;
  }
}

export function startedUsing(before: Usage, after: Usage): Usage {
  const added = (device: keyof Usage): string[] => after[device].filter(program => !before[device].includes(program));
  return { microphone: added('microphone'), camera: added('camera') };
}
