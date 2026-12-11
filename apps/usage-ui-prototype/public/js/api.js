export async function fetchUsage(force = false) {
	const response = await fetch(`/api/usage${force ? '?refresh=1' : ''}`, {
		cache: 'no-store',
	});
	if (!response.ok) {
		throw new Error((await response.text()) || `HTTP ${response.status}`);
	}
	return response.json();
}
