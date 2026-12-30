// The More list, and the settings that choose what has its own button on the bar.
import { FEATURES, readPins, togglePin, type Feature } from './pins.ts';
import { text } from './text.ts';

const PINS_KEY = 'pins';
const getElement = (id: string): HTMLElement => document.getElementById(id)!;
let pins = readPins(localStorage.getItem(PINS_KEY));

function showPins(): void {
  for (const feature of FEATURES) getElement(`open-${feature}`).toggleAttribute('data-unpinned', !pins.includes(feature));
}

function createRow(content: (string | Node)[], run: () => void): HTMLLIElement {
  const row = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.append(...content);
  button.addEventListener('click', run);
  row.append(button);
  return row;
}

const createElement = (tag: string, content: string): HTMLElement => Object.assign(document.createElement(tag), { textContent: content });
const createName = (feature: Feature): Node[] => [getElement(`open-${feature}`).querySelector('svg, .bars')!.cloneNode(true), createElement('span', text.features[feature])];

export function showMore(open: (feature: Feature) => void): void {
  // A tool that has nothing to show, such as ports with none in use, has its button hidden.
  const listed = FEATURES.filter(feature => !pins.includes(feature) && !getElement(`open-${feature}`).hidden);
  const rows = listed.map(feature => createRow([...createName(feature), createElement('small', getElement(`open-${feature}`).textContent!.trim())], () => open(feature)));
  getElement('more-list').replaceChildren(...rows);
  getElement('more-note').textContent = listed.length === 0 ? text.allPinned : '';
}

export function showSettings(): void {
  const rows = FEATURES.map(feature => {
    const isPinned = pins.includes(feature);
    const toggle = createElement('i', '');
    toggle.className = 'switch';
    const row = createRow([...createName(feature), toggle], () => {
      const next = togglePin(pins, feature);
      const isRefused = next === pins;
      pins = next;
      localStorage.setItem(PINS_KEY, JSON.stringify(pins));
      showPins();
      showSettings();
      if (isRefused) getElement('settings-note').textContent = text.pinLimit;
    });
    const button = row.querySelector('button')!;
    button.role = 'switch';
    button.ariaChecked = toggle.ariaChecked = String(isPinned);
    return row;
  });
  getElement('settings-list').replaceChildren(...rows);
  getElement('settings-note').textContent = text.pinHint;
}

export const setUpPins = showPins;
