import { esc } from './format.js';

let keyHandler = null;

export function renderSwitcher(key, variants, onChange) {
	document.getElementById('proto-switcher')?.remove();
	if (keyHandler) document.removeEventListener('keydown', keyHandler);

	const index = Math.max(
		0,
		variants.findIndex(([variantKey]) => variantKey === key),
	);
	const [currentKey, currentName] = variants[index];
	const bar = document.createElement('div');
	bar.id = 'proto-switcher';
	bar.className = 'proto-switcher';
	bar.innerHTML = `
		<button data-step="-1" aria-label="Previous variant">←</button>
		<span class="name">${esc(currentKey)} · ${esc(currentName)}</span>
		<button data-step="1" aria-label="Next variant">→</button>
	`;

	const step = (delta) => {
		const next = (index + delta + variants.length) % variants.length;
		onChange(variants[next][0]);
	};

	bar.querySelectorAll('[data-step]').forEach((button) => {
		button.addEventListener('click', () => step(Number(button.dataset.step)));
	});

	keyHandler = (event) => {
		if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
		const element = document.activeElement;
		if (
			element &&
			(element.tagName === 'INPUT' || element.tagName === 'TEXTAREA' || element.isContentEditable)
		) {
			return;
		}
		event.preventDefault();
		step(event.key === 'ArrowLeft' ? -1 : 1);
	};
	document.addEventListener('keydown', keyHandler);

	// Keep the bar off a non-local host so a stray deploy cannot show it.
	if (!['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
		bar.style.display = 'none';
	}

	document.body.appendChild(bar);
}
