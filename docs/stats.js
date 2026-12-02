async function loadStats() {
  const status = document.getElementById('status');
  status.textContent = 'Loading counts from GitHub…';
  try {
    const response = await fetch('https://api.github.com/users/audiodistorting-sys');
    if (!response.ok) throw new Error(`GitHub returned ${response.status}`);
    const profile = await response.json();
    for (const field of ['public_repos', 'followers', 'following']) {
      document.getElementById(field).textContent = profile[field].toLocaleString();
    }
    status.textContent = 'Source: public GitHub profile';
  } catch {
    status.textContent = 'Counts are unavailable right now. You can still visit my GitHub below.';
  }
}

loadStats();
