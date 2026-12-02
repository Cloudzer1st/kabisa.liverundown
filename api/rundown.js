export default async function handler(req, res) {
  const { GITHUB_TOKEN, GITHUB_OWNER, GITHUB_REPO, GITHUB_BRANCH = 'main', ADMIN_PIN = '' } = process.env;
  const filePath = 'data/rundown.json';
  const apiUrl = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${filePath}`;

  if (!GITHUB_TOKEN || !GITHUB_OWNER || !GITHUB_REPO) {
    return res.status(500).json({ error: 'GitHub env belum dikonfigurasi di Vercel' });
  }

  const headers = {
    Authorization: `Bearer ${GITHUB_TOKEN}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };

  if (req.method === 'GET') {
    const r = await fetch(`${apiUrl}?ref=${GITHUB_BRANCH}`, { headers, cache: 'no-store' });
    if (!r.ok) return res.status(r.status).json({ error: 'Gagal baca file di GitHub' });
    const json = await r.json();
    const content = JSON.parse(Buffer.from(json.content, 'base64').toString('utf8'));
    return res.status(200).json({ data: content, sha: json.sha });
  }

  if (req.method === 'POST') {
    const { payload, pin } = req.body || {};
    if (ADMIN_PIN && pin !== ADMIN_PIN) {
      return res.status(401).json({ error: 'PIN tidak valid' });
    }
    if (!payload) return res.status(400).json({ error: 'Payload kosong' });

    const getRes = await fetch(`${apiUrl}?ref=${GITHUB_BRANCH}`, { headers, cache: 'no-store' });
    const sha = getRes.ok ? (await getRes.json()).sha : undefined;

    const encoded = Buffer.from(JSON.stringify(payload, null, 2), 'utf8').toString('base64');
    const putRes = await fetch(apiUrl, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        message: `chore(rundown): sync ${new Date().toISOString()}`,
        content: encoded,
        branch: GITHUB_BRANCH,
        ...(sha ? { sha } : {}),
      }),
    });

    if (!putRes.ok) {
      const errTxt = await putRes.text();
      return res.status(putRes.status).json({ error: 'Gagal commit ke GitHub', detail: errTxt });
    }
    const result = await putRes.json();
    return res.status(200).json({ ok: true, commitSha: result.commit?.sha });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}