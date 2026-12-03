export const token = {
  get: () => localStorage.getItem('token'),
  set: (t) => localStorage.setItem('token', t),
  clear: () => localStorage.removeItem('token'),
}

async function call(method, url, body) {
  const headers = { 'Content-Type': 'application/json' }
  if (token.get()) headers.Authorization = 'Bearer ' + token.get()
  const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined })

  let data = null
  const text = await res.text()
  if (text) { try { data = JSON.parse(text) } catch { data = null } }

  if (!res.ok) {
    if (res.status === 401 && !url.startsWith('/api/auth/')) {
      token.clear()
      window.dispatchEvent(new Event('logged-out'))
    }
    throw new Error(data?.message || 'Server said ' + res.status)
  }
  return data
}

export const api = {
  raw: call,
  list: (name, query = '') => call('GET', `/api/${name}${query}`),
  save: (name, item) => call('POST', `/api/${name}`, item),
  remove: (name, id) => call('DELETE', `/api/${name}/${id}`),
}
