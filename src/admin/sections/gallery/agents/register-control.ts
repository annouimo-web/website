import { mountProgressControl } from './control';

// Register before any page inserts cloned progress-control templates.
if (!customElements.get('progress-control')) {
  customElements.define('progress-control', class extends HTMLElement {
    connectedCallback() { void mountProgressControl(this); }
  });
}
