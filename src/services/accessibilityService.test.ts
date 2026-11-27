import { fireEvent } from '@testing-library/react';
import accessibilityService from './accessibilityService';

const skipLink = document.querySelector<HTMLAnchorElement>('a.skip-link')!;
let fixture: HTMLDivElement;

beforeEach(() => {
  fixture = document.createElement('div');
  document.body.appendChild(fixture);
  window.history.replaceState(null, '', '/#/invoices');
});

afterEach(() => {
  fixture.remove();
  jest.restoreAllMocks();
});

it('provides one German keyboard skip link without fragile inline hiding', () => {
  expect(document.querySelectorAll('a.skip-link')).toHaveLength(1);
  expect(document.body.firstElementChild).toBe(skipLink);
  expect(skipLink).toHaveTextContent('Zum Hauptinhalt springen');
  expect(skipLink).toHaveAttribute('href', '#main-content');
  expect(skipLink.style.cssText).toBe('');
});

it('focuses the explicit page content instead of the surrounding navigation without changing the hash route', () => {
  fixture.innerHTML = '<main><button>Menü</button><section id="main-content" tabindex="0">Rechnungen</section></main>';
  const main = document.getElementById('main-content')!;
  const scroll = jest.spyOn(main, 'scrollIntoView');
  const activated = fireEvent.click(skipLink);
  expect(activated).toBe(false);
  expect(main).toHaveFocus();
  expect(main).toHaveAttribute('tabindex', '0');
  expect(scroll).toHaveBeenCalledWith({ block: 'start' });
  expect(window.location.hash).toBe('#/invoices');
});

it('supports a semantic main fallback and removes only its own temporary tabindex on blur', () => {
  fixture.innerHTML = '<main>Arbeitsbereich</main><button>Weiter</button>';
  const main = fixture.querySelector('main')!;
  fireEvent.click(skipLink);
  expect(main).toHaveFocus();
  expect(main).toHaveAttribute('tabindex', '-1');
  fixture.querySelector('button')!.focus();
  expect(main).not.toHaveAttribute('tabindex');
});

it('supports a role-based main landmark', () => {
  fixture.innerHTML = '<section role="main">Arbeitsbereich</section>';
  fireEvent.click(skipLink);
  expect(fixture.firstElementChild).toHaveFocus();
  expect(window.location.hash).toBe('#/invoices');
});

it('can focus the application root on pages without a separate main landmark', () => {
  fixture.innerHTML = '<div id="root">Anmeldung</div>';
  fireEvent.click(skipLink);
  expect(document.getElementById('root')).toHaveFocus();
  expect(window.location.hash).toBe('#/invoices');
});

it('never turns an absent target into hash-router navigation', () => {
  expect(fireEvent.click(skipLink)).toBe(false);
  expect(window.location.hash).toBe('#/invoices');
});

it('uses the same safe jump for Alt+1 and announces it in German', () => {
  fixture.innerHTML = '<main id="main-content" tabindex="-1">Rechnungen</main>';
  const announce = jest.spyOn(accessibilityService, 'announce');
  expect(fireEvent.keyDown(document, { key: '1', altKey: true })).toBe(false);
  expect(document.getElementById('main-content')).toHaveFocus();
  expect(announce).toHaveBeenCalledWith('Zum Hauptinhalt gewechselt');
  expect(window.location.hash).toBe('#/invoices');
});

it.each(['dialog', 'alertdialog'])('does not move focus behind an open %s with either shortcut or the skip link', role => {
  fixture.innerHTML = `<nav tabindex="0">Navigation</nav><main id="main-content">Rechnungen</main><div role="${role}" aria-modal="true"><button>Schließen</button></div>`;
  const button = fixture.querySelector('button')!;
  const announce = jest.spyOn(accessibilityService, 'announce');
  button.focus();
  fireEvent.click(skipLink);
  expect(button).toHaveFocus();
  fireEvent.keyDown(document, { key: '1', altKey: true });
  expect(button).toHaveFocus();
  fireEvent.keyDown(document, { key: '2', altKey: true });
  expect(button).toHaveFocus();
  expect(announce).not.toHaveBeenCalled();
  expect(document.getElementById('main-content')).not.toHaveAttribute('tabindex');
  expect(window.location.hash).toBe('#/invoices');
});

it('does not label every mouse or programmatic focus as keyboard focus', () => {
  fixture.innerHTML = '<button>Aktion</button><a href="#/projects">Projekte</a>';
  for (const element of fixture.querySelectorAll<HTMLElement>('button, a')) {
    fireEvent.pointerDown(element, { pointerType: 'mouse' });
    element.focus();
    expect(element).not.toHaveClass('focus-visible');
  }
});

it('does not override a Tab event already handled by a dialog or menu focus scope', () => {
  fixture.innerHTML = '<div role="dialog" aria-modal="true"><button>Erste Aktion</button><button>Letzte Aktion</button></div>';
  const buttons = fixture.querySelectorAll('button');
  buttons[1].focus();
  buttons[1].addEventListener('keydown', event => event.preventDefault());
  expect(fireEvent.keyDown(buttons[1], { key: 'Tab' })).toBe(false);
  expect(buttons[1]).toHaveFocus();
});

it('focuses the visible sidebar before a breadcrumb nav and restores its temporary tabindex', () => {
  fixture.innerHTML = '<nav tabindex="0">Brotkrumen</nav><div data-sidebar="sidebar">Arbeitsbereiche</div><button>Weiter</button>';
  const sidebar = fixture.querySelector('[data-sidebar]')!;
  const announce = jest.spyOn(accessibilityService, 'announce');
  expect(fireEvent.keyDown(document, { key: '2', altKey: true })).toBe(false);
  expect(sidebar).toHaveFocus();
  expect(sidebar).toHaveAttribute('tabindex', '-1');
  expect(announce).toHaveBeenCalledWith('Zur Navigation gewechselt');
  fixture.querySelector('button')!.focus();
  expect(sidebar).not.toHaveAttribute('tabindex');
  expect(window.location.hash).toBe('#/invoices');
});

it('ignores sidebars and navigation hidden by an ancestor', () => {
  fixture.innerHTML = '<div style="display:none"><div data-sidebar="sidebar">Ausgeblendet</div><nav tabindex="0">Versteckte Navigation</nav></div><div inert><nav tabindex="0">Inaktiv</nav></div><nav id="visible-navigation">Sichtbare Navigation</nav>';
  fireEvent.keyDown(document, { key: '2', altKey: true });
  expect(document.getElementById('visible-navigation')).toHaveFocus();
});

it('does not treat a hidden or closing dialog as an active modal', () => {
  fixture.innerHTML = '<main id="main-content">Rechnungen</main><div hidden><div role="dialog" aria-modal="true">Verborgen</div></div><div role="alertdialog" aria-modal="true" data-state="closed">Geschlossen</div>';
  fireEvent.keyDown(document, { key: '1', altKey: true });
  expect(document.getElementById('main-content')).toHaveFocus();
});

it.each([{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { isComposing: true }])('does not steal modified or composing shortcuts (%j)', modifiers => {
  fixture.innerHTML = '<main id="main-content" tabindex="0">Rechnungen</main><nav tabindex="0">Navigation</nav><button>Aktuelle Aktion</button>';
  const button = fixture.querySelector('button')!;
  button.focus();
  for (const key of ['1', '2']) {
    expect(fireEvent.keyDown(document, { key, altKey: true, ...modifiers })).toBe(true);
    expect(button).toHaveFocus();
  }
});

it('respects a shortcut already handled by the focused control', () => {
  fixture.innerHTML = '<main id="main-content" tabindex="0">Rechnungen</main><button>Editor</button>';
  const button = fixture.querySelector('button')!;
  button.focus();
  button.addEventListener('keydown', event => event.preventDefault());
  fireEvent.keyDown(button, { key: '1', altKey: true });
  expect(button).toHaveFocus();
});

it('keeps inline text links recognizable without forcing underlines onto navigation controls', () => {
  fixture.innerHTML = '<a href="/help" id="text-link">Weitere Informationen</a><a href="/projects" data-sidebar="menu-button">Projekte</a><a href="/quotes" data-sidebar="menu-sub-button">Angebote</a><a href="/settings" role="menuitem">Einstellungen</a><a href="/settings" role="menuitemcheckbox">Option</a><a href="/settings" role="menuitemradio">Auswahloption</a><a href="/settings" role="tab">Bereich</a><a href="/settings" role="button">Aktion</a><a href="/settings" class="button">Knopf</a>';
  const rules = Array.from(document.styleSheets).flatMap(sheet => Array.from(sheet.cssRules));
  const textLinkRule = rules.find(rule => rule instanceof CSSStyleRule && rule.selectorText.startsWith('a:not(.button)')) as CSSStyleRule;
  expect(textLinkRule).toBeDefined();
  const textLink = document.getElementById('text-link')!;
  expect(textLink.matches(textLinkRule.selectorText)).toBe(true);
  expect(window.getComputedStyle(textLink).textDecoration).toBe('underline');
  for (const control of fixture.querySelectorAll('a:not(#text-link)')) {
    expect(control.matches(textLinkRule.selectorText)).toBe(false);
  }
});

it.each(['collapsed desktop', 'closed mobile'])('focuses the visible navigation trigger instead of an offscreen sidebar or breadcrumb (%s)', mode => {
  fixture.innerHTML = `<button data-sidebar="trigger">Navigation öffnen</button>${mode === 'collapsed desktop' ? '<div data-state="collapsed" data-collapsible="offcanvas"><div data-sidebar="sidebar">Ausgeklappt sichtbar</div></div>' : ''}<nav tabindex="0" aria-label="breadcrumb">Brotkrumen</nav>`;
  fireEvent.keyDown(document, { key: '2', altKey: true });
  expect(fixture.querySelector('button')).toHaveFocus();
  expect(fixture.querySelector('button')).not.toHaveAttribute('tabindex');
  expect(window.location.hash).toBe('#/invoices');
});

it('keeps a collapsed but visible icon sidebar available to the navigation shortcut', () => {
  fixture.innerHTML = '<button data-sidebar="trigger">Navigation umschalten</button><div data-state="collapsed" data-collapsible="icon"><div data-sidebar="sidebar">Sichtbare Symbole</div></div>';
  fireEvent.keyDown(document, { key: '2', altKey: true });
  expect(fixture.querySelector('[data-sidebar="sidebar"]')).toHaveFocus();
});
