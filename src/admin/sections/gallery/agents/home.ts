import type { AnnSelect } from '../../../../shared/design/controls/agents/select';

export function mountGallery(root: HTMLElement) {
  const select = root.querySelector<AnnSelect>('#gallery-scenario')!;
  const scenarios = root.querySelectorAll<HTMLElement>('[data-scenario]');
  select.addEventListener('change', () => {
    for (const scene of scenarios) scene.hidden = scene.dataset.scenario !== select.value;
  });
}
