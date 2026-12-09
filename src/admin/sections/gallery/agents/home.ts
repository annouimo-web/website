export function mountGallery(root: HTMLElement) {
  const select = root.querySelector<HTMLElement>('#gallery-scenario')!;
  const scenarios = root.querySelectorAll<HTMLElement>('[data-scenario]');
  select.addEventListener('change', () => {
    for (const scene of scenarios) scene.hidden = scene.dataset.scenario !== select.dataset.value;
  });
}
